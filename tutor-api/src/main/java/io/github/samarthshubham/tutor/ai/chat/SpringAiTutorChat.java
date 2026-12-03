package io.github.samarthshubham.tutor.ai.chat;

import io.github.samarthshubham.tutor.ai.api.AiFeature;
import io.github.samarthshubham.tutor.ai.api.ChatChunk;
import io.github.samarthshubham.tutor.ai.api.ChatMessage;
import io.github.samarthshubham.tutor.ai.api.ChatTurn;
import io.github.samarthshubham.tutor.ai.api.ContentSearch;
import io.github.samarthshubham.tutor.ai.api.InvalidModelOutputException;
import io.github.samarthshubham.tutor.ai.api.StudentContextProvider;
import io.github.samarthshubham.tutor.ai.api.TutorChat;
import io.github.samarthshubham.tutor.ai.config.AiProperties;
import io.github.samarthshubham.tutor.ai.log.AiCallLogger;
import io.github.samarthshubham.tutor.ai.prompt.PromptCatalog;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.client.ChatClientRequest;
import org.springframework.ai.chat.client.ChatClientResponse;
import org.springframework.ai.chat.client.advisor.MessageChatMemoryAdvisor;
import org.springframework.ai.chat.client.advisor.ToolCallingAdvisor;
import org.springframework.ai.chat.client.advisor.api.StreamAdvisor;
import org.springframework.ai.chat.client.advisor.api.StreamAdvisorChain;
import org.springframework.ai.chat.memory.ChatMemory;
import org.springframework.ai.chat.memory.repository.jdbc.JdbcChatMemoryRepository;
import org.springframework.ai.chat.messages.Message;
import org.springframework.ai.chat.messages.MessageType;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.model.tool.ToolCallingManager;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

@Component
public class SpringAiTutorChat implements TutorChat {
  private final ChatClient client;
  private final ChatMemory memory;
  private final TutorChatPrompt prompt;
  private final String version;
  private final AiCallLogger calls;
  private final ContentSearch search;
  private final StudentContextProvider progress;
  private final MeterRegistry metrics;
  private final AnswerLeakGuard guard;
  private final Counter retries;

  public SpringAiTutorChat(
      ChatModel model,
      ChatMemory memory,
      PromptCatalog catalog,
      AiCallLogger calls,
      AiProperties properties,
      ContentSearch search,
      StudentContextProvider progress,
      MeterRegistry metrics,
      AnswerLeakGuard guard) {
    this.memory = memory;
    this.client =
        ChatClient.builder(model)
            .defaultAdvisors(
                new RequireReplyText(properties.timeout().chatFirstToken()),
                ToolCallingAdvisor.builder()
                    .toolCallingManager(
                        ToolCallingManager.builder()
                            .toolExecutionExceptionProcessor(
                                error -> "Tool unavailable. Continue without its result.")
                            .build())
                    .build())
            .build();
    var source = catalog.get("tutor-chat");
    this.prompt = new TutorChatPrompt(source);
    this.version = source.version();
    this.calls = calls;
    this.search = search;
    this.progress = progress;
    this.metrics = metrics;
    this.guard = guard;
    this.retries = metrics.counter("tutor.ai.chat.retries");
  }

  @Override
  public Flux<ChatChunk> reply(ChatTurn turn) {
    return Flux.defer(() -> {
      var tools = new TutorTools(turn.studentId(), turn.courseId(), search, progress, metrics);
      var releasedText = new AtomicBoolean();
      return calls
          .recordStream(
              AiFeature.CHAT,
              version,
              turn.studentId(),
              () ->
                  attempt(turn, tools)
                      .doOnNext(response -> {
                        if (StringUtils.hasText(textOf(response))) {
                          releasedText.set(true);
                        }
                      })
                      .onErrorResume(
                          UnusableReply.class,
                          error -> {
                            if (releasedText.get()) {
                              return Flux.error(error);
                            }
                            retries.increment();
                            tools.clearSources();
                            return attempt(turn, tools);
                          }))
          .skipUntil(response -> StringUtils.hasText(textOf(response)))
          .<ChatChunk>handle((response, sink) -> {
            String text = textOf(response);
            if (text != null && !text.isEmpty()) {
              sink.next(new ChatChunk.Token(text));
            }
          })
          .concatWith(Mono.fromSupplier(() -> new ChatChunk.Done(tools.sources())));
    });
  }

  private Flux<ChatResponse> attempt(ChatTurn turn, TutorTools tools) {
    return client
        .prompt()
        .system(spec -> spec.text(prompt.render(turn)))
        .user(spec -> spec.text(turn.text()))
        .tools(tools)
        .advisors(
            MessageChatMemoryAdvisor.builder(new TurnMemory(memory, turn.text())).build(),
            new GuardReply(turn, guard))
        .advisors(spec -> spec.param(ChatMemory.CONVERSATION_ID, turn.conversationId().toString()))
        .stream()
        .chatResponse();
  }

  private static boolean isBadAssistantReply(Message message) {
    return message.getMessageType() == MessageType.ASSISTANT
        && TutorReplyFilter.containsArtifact(message.getText());
  }

  private static String textOf(ChatResponse response) {
    return response == null || response.getResult() == null
        ? null
        : response.getResult().getOutput().getText();
  }

  @Override
  public List<ChatMessage> history(UUID conversationId) {
    return memory.get(conversationId.toString()).stream()
        .filter(message -> !isBadAssistantReply(message))
        .map(message ->
            new ChatMessage(
                ChatMessage.Role.valueOf(message.getMessageType().name()),
                message.getText(),
                (Instant) message.getMetadata().get(JdbcChatMemoryRepository.CONVERSATION_TS)))
        .toList();
  }

  private record GuardReply(ChatTurn turn, AnswerLeakGuard guard) implements StreamAdvisor {
    @Override
    public String getName() {
      return getClass().getSimpleName();
    }

    @Override
    public int getOrder() {
      return DEFAULT_CHAT_MEMORY_PRECEDENCE_ORDER + 1;
    }

    @Override
    public Flux<ChatClientResponse> adviseStream(
        ChatClientRequest request, StreamAdvisorChain chain) {
      // Frame user messages for the model. The memory advisor keeps the original text.
      List<Message> messages =
          request.prompt().getInstructions().stream()
              .map(message ->
                  message instanceof UserMessage user
                      ? user.mutate()
                          .text(
                              "<student_message>"
                                  + TutorChatPrompt.escape(user.getText())
                                  + "</student_message>")
                          .build()
                      : message)
              .toList();
      var framed =
          request.mutate().prompt(request.prompt().mutate().messages(messages).build()).build();
      return guard.apply(chain.nextStream(framed), turn);
    }
  }

  private record RequireReplyText(Duration timeout) implements StreamAdvisor {
    @Override
    public String getName() {
      return getClass().getSimpleName();
    }

    @Override
    public int getOrder() {
      // Reject unusable replies before the memory advisor commits an assistant message.
      return DEFAULT_CHAT_MEMORY_PRECEDENCE_ORDER + 2;
    }

    @Override
    public Flux<ChatClientResponse> adviseStream(
        ChatClientRequest request, StreamAdvisorChain chain) {
      return Flux.defer(() -> {
        var receivedText = new boolean[1];
        long deadline = System.nanoTime() + timeout.toNanos();
        return TutorReplyFilter.apply(chain.nextStream(request))
            .timeout(
                Mono.delay(timeout),
                response -> {
                  receivedText[0] |= StringUtils.hasText(textOf(response.chatResponse()));
                  return receivedText[0]
                      ? Mono.never()
                      : Mono.delay(Duration.ofNanos(Math.max(0, deadline - System.nanoTime())));
                })
            .publishOn(Schedulers.boundedElastic())
            .concatWith(
                Flux.defer(() -> receivedText[0] ? Flux.empty() : Flux.error(new UnusableReply())));
      });
    }
  }

  static final class UnusableReply extends InvalidModelOutputException {
    UnusableReply() {
      super("The tutor returned an unusable reply");
    }
  }

  private record TurnMemory(ChatMemory delegate, String userText) implements ChatMemory {
    @Override
    public List<Message> get(String id) {
      var history = delegate.get(id);
      // Make room for the new user message and start at a turn boundary.
      int first = Math.max(0, history.size() - JdbcTutorChatMemory.WINDOW + 1);
      while (first < history.size() && history.get(first).getMessageType() != MessageType.USER) {
        first++;
      }
      List<Message> clean = new ArrayList<>();
      for (int i = first; i < history.size(); i++) {
        var message = history.get(i);
        if (isBadAssistantReply(message)) {
          if (!clean.isEmpty() && clean.getLast().getMessageType() == MessageType.USER) {
            clean.removeLast();
          }
        } else {
          clean.add(message);
        }
      }
      return clean;
    }

    @Override
    public void add(String id, List<Message> messages) {
      // The advisor adds the input before streaming and the aggregated reply on completion.
      // Save both together so a failed stream can be retried without duplicating the input.
      if (messages.isEmpty() || messages.getFirst().getMessageType() != MessageType.ASSISTANT) {
        return;
      }
      delegate.add(id, List.of(new UserMessage(userText), messages.getFirst()));
    }

    @Override
    public void clear(String id) {
      delegate.clear(id);
    }
  }
}
