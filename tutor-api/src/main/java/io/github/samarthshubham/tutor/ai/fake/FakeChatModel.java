package io.github.samarthshubham.tutor.ai.fake;

import io.github.samarthshubham.tutor.ai.api.AiFeature;
import java.util.List;
import java.util.Optional;
import java.util.Queue;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.function.Function;
import java.util.function.Supplier;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.messages.AssistantMessage.ToolCall;
import org.springframework.ai.chat.messages.Message;
import org.springframework.ai.chat.messages.SystemMessage;
import org.springframework.ai.chat.metadata.ChatResponseMetadata;
import org.springframework.ai.chat.metadata.DefaultUsage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.ai.model.tool.ToolCallingChatOptions;
import reactor.core.publisher.Flux;

public class FakeChatModel implements ChatModel {

  public static final String MODEL = "fake";

  private static final String FEATURE_MARKER = "feature: ";

  private final Queue<Supplier<String>> nextReplies = new ConcurrentLinkedQueue<>();

  private final Queue<Function<Prompt, Flux<ChatResponse>>> nextStreams =
      new ConcurrentLinkedQueue<>();
  private volatile List<Message> lastStreamMessages = List.of();

  public void enqueueStream(Flux<String> stream) {
    nextStreams.add(prompt -> stream.map(text -> response(prompt, text)));
  }

  public void enqueueToolCalls(ToolCall... calls) {
    var message = AssistantMessage.builder().toolCalls(List.of(calls)).build();
    nextStreams.add(prompt -> Flux.just(new ChatResponse(List.of(new Generation(message)))));
  }

  @Override
  public ToolCallingChatOptions getOptions() {
    return ToolCallingChatOptions.builder().build();
  }

  public List<Message> lastStreamMessages() {
    return lastStreamMessages;
  }

  @Override
  public Flux<ChatResponse> stream(Prompt prompt) {
    return Flux.defer(() -> {
      lastStreamMessages = List.copyOf(prompt.getInstructions());
      var queued = nextStreams.poll();
      if (queued != null) {
        return queued.apply(prompt);
      }
      ChatResponse canned = call(prompt);
      return Flux.fromArray(canned.getResult().getOutput().getText().split("(?<= )"))
          .map(text ->
              new ChatResponse(
                  List.of(new Generation(new AssistantMessage(text))), canned.getMetadata()));
    });
  }

  public void enqueue(String reply) {
    nextReplies.add(() -> reply);
  }

  public void failNext(RuntimeException failure) {
    nextReplies.add(() -> {
      throw failure;
    });
  }

  @Override
  public ChatResponse call(Prompt prompt) {
    Supplier<String> queued = nextReplies.poll();
    String reply = queued != null ? queued.get() : cannedReply(featureOf(prompt), prompt);
    return response(prompt, reply);
  }

  private static ChatResponse response(Prompt prompt, String reply) {
    ChatResponseMetadata metadata =
        ChatResponseMetadata.builder()
            .model(MODEL)
            .usage(new DefaultUsage(wordCount(prompt.getContents()), wordCount(reply)))
            .build();
    return new ChatResponse(List.of(new Generation(new AssistantMessage(reply))), metadata);
  }

  private static String cannedReply(AiFeature feature, Prompt prompt) {
    if (feature == AiFeature.PING) {
      return "pong";
    }
    if (feature == AiFeature.QUESTION_GEN) {
      return FakeQuestionReply.render(prompt.getSystemMessages().getFirst().getText());
    }
    if (feature == AiFeature.GRADING) {
      return FakeGradingReply.render(prompt.getSystemMessages().getFirst().getText());
    }
    if (feature == AiFeature.CHAT) {
      return "What does your lesson say about this? Look for a clue in the examples.";
    }
    throw new IllegalStateException("FakeChatModel has no canned reply for feature " + feature);
  }

  private static AiFeature featureOf(Prompt prompt) {
    return prompt.getSystemMessages().stream()
        .map(SystemMessage::getText)
        .flatMap(text -> Optional.ofNullable(text).stream())
        .flatMap(String::lines)
        .filter(line -> line.startsWith(FEATURE_MARKER))
        .map(line -> AiFeature.valueOf(line.substring(FEATURE_MARKER.length()).trim()))
        .findFirst()
        .orElseThrow(
            () -> new IllegalStateException("Prompt has no 'feature: <AiFeature>' marker line"));
  }

  private static int wordCount(String text) {
    String trimmed = text == null ? "" : text.trim();
    return trimmed.isEmpty() ? 0 : trimmed.split("\\s+").length;
  }
}
