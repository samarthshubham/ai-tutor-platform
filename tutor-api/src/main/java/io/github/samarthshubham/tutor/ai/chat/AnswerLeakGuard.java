package io.github.samarthshubham.tutor.ai.chat;

import io.github.samarthshubham.tutor.ai.api.AiFeature;
import io.github.samarthshubham.tutor.ai.api.ChatTurn;
import io.github.samarthshubham.tutor.ai.api.ChatTurn.ProtectedQuestion;
import io.github.samarthshubham.tutor.ai.api.InvalidModelOutputException;
import io.github.samarthshubham.tutor.ai.api.QuestionType;
import io.github.samarthshubham.tutor.ai.embedding.CosineSimilarity;
import io.github.samarthshubham.tutor.ai.log.AiCallLogger;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.ai.chat.client.ChatClientResponse;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

@Component
final class AnswerLeakGuard {
  private static final Pattern SENTENCE_END = Pattern.compile("[.!?]+[\"')\\]]*(?=\\s|$)|\\R");
  private static final Pattern WORD = Pattern.compile("[\\p{L}\\p{N}]+");
  private static final Pattern ANSWER_PHRASE =
      Pattern.compile("\\b(?:the answer is|correct option|is correct)\\b");
  private static final String HINT =
      "I can't give you the answer to a question you're working on, but here is a way to think about it: ";

  private final EmbeddingModel embeddings;
  private final AiCallLogger calls;
  private final Counter triggered;
  private final double threshold;

  AnswerLeakGuard(
      EmbeddingModel embeddings,
      AiCallLogger calls,
      MeterRegistry metrics,
      @Value("${tutor.ai.chat.leak-threshold:0.90}") double threshold) {
    if (!Double.isFinite(threshold) || threshold < 0 || threshold > 1) {
      throw new IllegalArgumentException("Chat leak threshold must be between 0 and 1");
    }
    this.embeddings = embeddings;
    this.calls = calls;
    this.triggered = metrics.counter("tutor.ai.guard.triggered", "guard", "answer_leak");
    this.threshold = threshold;
  }

  Flux<ChatClientResponse> apply(Flux<ChatClientResponse> responses, ChatTurn turn) {
    if (turn.openQuestions().isEmpty()) {
      return responses;
    }
    return Flux.defer(() -> new GuardedReply(turn).apply(responses));
  }

  private List<float[]> embed(List<String> texts, UUID studentId) {
    return calls.recordEmbedding(
        AiFeature.CHAT_GUARD,
        studentId,
        () -> {
          var vectors = embeddings.embed(texts);
          if (vectors.size() != texts.size()
              || vectors.stream().anyMatch(vector -> !valid(vector))) {
            throw new InvalidModelOutputException("Unexpected chat guard embedding");
          }
          return vectors;
        });
  }

  private static boolean valid(float[] vector) {
    if (vector == null || vector.length == 0) {
      return false;
    }
    boolean nonzero = false;
    for (float value : vector) {
      if (!Float.isFinite(value)) {
        return false;
      }
      nonzero |= value != 0;
    }
    return nonzero;
  }

  private static String hint(QuestionType type) {
    return HINT
        + switch (type) {
          case MCQ ->
              "Rule out options that conflict with what you know, then compare the remaining ones.";
          case SHORT -> "Identify the main idea and explain how it connects to the question.";
          case WRITING -> "Outline your main idea and choose evidence that supports it.";
        };
  }

  private final class GuardedReply {
    private final ChatTurn turn;
    private final StringBuilder pending = new StringBuilder();
    private List<float[]> references;
    private ChatClientResponse last;
    private boolean stopped;
    private boolean releasedText;

    GuardedReply(ChatTurn turn) {
      this.turn = turn;
    }

    Flux<ChatClientResponse> apply(Flux<ChatClientResponse> responses) {
      return responses
          .concatMap(response -> {
            last = response;
            var generation =
                response.chatResponse() == null ? null : response.chatResponse().getResult();
            String text = generation == null ? null : generation.getOutput().getText();
            if (text == null || text.isEmpty()) {
              return Mono.just(response);
            }
            pending.append(text);
            var matcher = SENTENCE_END.matcher(pending);
            List<String> complete = new ArrayList<>();
            int start = 0;
            while (matcher.find()) {
              complete.add(pending.substring(start, matcher.end()));
              start = matcher.end();
            }
            pending.delete(0, start);
            if (complete.isEmpty()) {
              return Mono.just(withText(response, ""));
            }
            return Flux.fromIterable(complete).map(sentence -> check(response, sentence));
          })
          .concatWith(
              Mono.defer(() ->
                  pending.isEmpty() ? Mono.empty() : Mono.just(check(last, pending.toString()))))
          .takeUntil(response -> stopped);
    }

    private ChatClientResponse check(ChatClientResponse response, String sentence) {
      ProtectedQuestion leak = detect(sentence);
      if (leak != null) {
        triggered.increment();
        stopped = true;
        return withText(response, (releasedText ? "\n\n" : "") + hint(leak.type()));
      }
      releasedText |= !sentence.isBlank();
      return withText(response, sentence);
    }

    private ProtectedQuestion detect(String sentence) {
      String normalized = sentence.toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
      var questions = turn.openQuestions();
      if (ANSWER_PHRASE.matcher(normalized).find()) {
        for (var question : questions) {
          if (question.type() == QuestionType.MCQ
              && exactOption(normalized, question.referenceAnswer())) {
            return question;
          }
        }
      }
      if (WORD.matcher(sentence).results().limit(6).count() < 6) {
        return null;
      }
      if (references == null) {
        references =
            embed(
                questions.stream().map(ProtectedQuestion::referenceAnswer).toList(),
                turn.studentId());
      }
      float[] vector = embed(List.of(sentence.strip()), turn.studentId()).getFirst();
      for (int i = 0; i < questions.size(); i++) {
        if (CosineSimilarity.between(vector, references.get(i)) >= threshold) {
          return questions.get(i);
        }
      }
      return null;
    }

    private boolean exactOption(String text, String option) {
      String normalized = option.toLowerCase(Locale.ROOT).strip().replaceAll("\\s+", " ");
      return Pattern.compile(
              "(?<![\\p{L}\\p{N}])" + Pattern.quote(normalized) + "(?![\\p{L}\\p{N}])")
          .matcher(text)
          .find();
    }

    private ChatClientResponse withText(ChatClientResponse response, String text) {
      var generation = new Generation(new AssistantMessage(text));
      return response
          .mutate()
          .chatResponse(
              new ChatResponse(List.of(generation), response.chatResponse().getMetadata()))
          .build();
    }
  }
}
