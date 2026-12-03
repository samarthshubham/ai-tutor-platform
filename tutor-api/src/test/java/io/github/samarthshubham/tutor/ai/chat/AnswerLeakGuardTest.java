package io.github.samarthshubham.tutor.ai.chat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import io.github.samarthshubham.tutor.ai.api.AiFeature;
import io.github.samarthshubham.tutor.ai.api.ChatTurn;
import io.github.samarthshubham.tutor.ai.api.ChatTurn.ProtectedQuestion;
import io.github.samarthshubham.tutor.ai.api.InvalidModelOutputException;
import io.github.samarthshubham.tutor.ai.api.QuestionType;
import io.github.samarthshubham.tutor.ai.log.AiCallLogger;
import io.github.samarthshubham.tutor.common.api.AiUnavailableException;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.client.ChatClientResponse;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.ai.embedding.EmbeddingModel;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Sinks;

class AnswerLeakGuardTest {
  private static final String ANSWER = "Roots take up water through root hairs.";
  private static final String LEAK = "Plants absorb water by using their root hairs.";
  private static final String NEAR_MISS = "Compare the root diagrams from the two lessons.";
  private static final ProtectedQuestion WRITTEN =
      new ProtectedQuestion("How does water enter a plant?", ANSWER, QuestionType.SHORT);

  private final UUID student = UUID.randomUUID();
  private final EmbeddingModel embedding = mock(EmbeddingModel.class);
  private final AiCallLogger calls = mock(AiCallLogger.class);
  private final SimpleMeterRegistry meters = new SimpleMeterRegistry();
  private final AnswerLeakGuard guard = new AnswerLeakGuard(embedding, calls, meters, 0.90);

  AnswerLeakGuardTest() {
    when(calls.recordEmbedding(eq(AiFeature.CHAT_GUARD), eq(student), any()))
        .thenAnswer(invocation -> invocation.<Supplier<?>>getArgument(2).get());
    when(embedding.embed(List.of(ANSWER))).thenReturn(List.of(new float[] {1, 0}));
    when(embedding.embed(List.of(LEAK))).thenReturn(List.of(new float[] {1, 0}));
    when(embedding.embed(List.of(NEAR_MISS))).thenReturn(List.of(new float[] {0.8f, 0.6f}));
  }

  @Test
  void replacesAParaphrasedAnswerAndDropsTheRestOfTheReply() {
    var outputs =
        texts(
                Flux.just(
                    response(NEAR_MISS + " Plants absorb "),
                    response("water by using their root hairs. Leave this out.")),
                WRITTEN)
            .collectList()
            .block(Duration.ofSeconds(5));
    assertThat(outputs).hasSize(2).first().isEqualTo(NEAR_MISS);
    assertThat(outputs.getLast())
        .contains("I can't give you the answer", "Identify the main idea")
        .doesNotContain(LEAK, "Leave this out");
    assertThat(meters.counter("tutor.ai.guard.triggered", "guard", "answer_leak").count())
        .isEqualTo(1);
  }

  @Test
  void releasesTheFirstSafeSentenceBeforeTheNextSentenceArrives() {
    var source = Sinks.many().unicast().<ChatClientResponse>onBackpressureBuffer();
    List<String> received = new ArrayList<>();
    var subscriber = texts(source.asFlux(), WRITTEN).subscribe(received::add);
    try {
      source.tryEmitNext(response("Compare the root "));
      assertThat(received).isEmpty();
      source.tryEmitNext(response("diagrams from the two lessons."));
      assertThat(received).containsExactly(NEAR_MISS);
      source.tryEmitNext(response(" Try again"));
      assertThat(received).containsExactly(NEAR_MISS);
      source.tryEmitComplete();
      assertThat(received).containsExactly(NEAR_MISS, " Try again");
    } finally {
      subscriber.dispose();
    }
  }

  @Test
  void withholdsAnUncheckedSentenceWhenItsEmbeddingFails() {
    var failure = new AiUnavailableException("Embedding unavailable");
    when(embedding.embed(List.of(LEAK))).thenThrow(failure);
    List<String> received = new ArrayList<>();
    var reply = texts(Flux.just(response(NEAR_MISS), response(LEAK)), WRITTEN);

    assertThatThrownBy(() -> reply.doOnNext(received::add).blockLast(Duration.ofSeconds(5)))
        .isSameAs(failure);
    assertThat(received).containsExactly(NEAR_MISS);
  }

  @Test
  void withholdsAnUncheckedSentenceWhenItsEmbeddingIsInvalid() {
    when(embedding.embed(List.of(LEAK))).thenReturn(List.of(new float[] {0, 0}));
    List<String> received = new ArrayList<>();
    var reply = texts(Flux.just(response(LEAK)), WRITTEN);

    assertThatThrownBy(() -> reply.doOnNext(received::add).blockLast(Duration.ofSeconds(5)))
        .isInstanceOf(InvalidModelOutputException.class);
    assertThat(received).isEmpty();
  }

  @Test
  void shortSentencesAvoidEmbeddingsButDirectlyStatingTheCorrectOptionTriggers() {
    var question = new ProtectedQuestion("What carries water?", "Xylem", QuestionType.MCQ);
    assertThat(
            texts(Flux.just(response("Try the diagram. The answer is xylem.")), question)
                .collectList()
                .block(Duration.ofSeconds(5)))
        .satisfiesExactly(
            text -> assertThat(text).isEqualTo("Try the diagram."),
            text -> assertThat(text).contains("Rule out options").doesNotContain("xylem"));
    verifyNoInteractions(embedding);
  }

  @Test
  void leavesOriginalChunksIntactWhenThereAreNoOpenQuestions() {
    assertThat(
            texts(Flux.just(response("Compare"), response(" the diagrams.")))
                .collectList()
                .block(Duration.ofSeconds(5)))
        .containsExactly("Compare", " the diagrams.");
    verifyNoInteractions(embedding);
  }

  private Flux<String> texts(Flux<ChatClientResponse> input, ProtectedQuestion... questions) {
    var turn =
        new ChatTurn(
            UUID.randomUUID(), student, UUID.randomUUID(), "Help", List.of(questions), "Science");
    return guard
        .apply(input, turn)
        .map(chunk -> chunk.chatResponse().getResult().getOutput().getText())
        .filter(text -> !text.isEmpty());
  }

  private ChatClientResponse response(String text) {
    return new ChatClientResponse(
        new ChatResponse(List.of(new Generation(new AssistantMessage(text)))), Map.of());
  }
}
