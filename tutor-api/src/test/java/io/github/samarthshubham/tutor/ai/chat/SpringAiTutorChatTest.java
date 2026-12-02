package io.github.samarthshubham.tutor.ai.chat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import io.github.samarthshubham.tutor.ai.api.AiFeature;
import io.github.samarthshubham.tutor.ai.api.ChatChunk;
import io.github.samarthshubham.tutor.ai.api.ChatTurn;
import io.github.samarthshubham.tutor.ai.config.AiProperties;
import io.github.samarthshubham.tutor.ai.fake.FakeChatModel;
import io.github.samarthshubham.tutor.ai.log.AiCallLogger;
import io.github.samarthshubham.tutor.ai.prompt.PromptCatalog;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.memory.InMemoryChatMemoryRepository;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import reactor.core.publisher.Flux;

class SpringAiTutorChatTest {
  private final FakeChatModel model = new FakeChatModel();
  private final UUID user = UUID.randomUUID();
  private final ChatTurn turn =
      new ChatTurn(
          UUID.randomUUID(), user, UUID.randomUUID(), "Why do roots branch?", List.of(), "Botany");
  private final SpringAiTutorChat chat;

  SpringAiTutorChatTest() {
    var logger = mock(AiCallLogger.class);
    when(logger.recordStream(eq(AiFeature.CHAT), eq("tutor-chat.v1"), eq(user), any()))
        .thenAnswer(call -> Flux.defer(call.<Supplier<Flux<ChatResponse>>>getArgument(3)));
    var properties = mock(AiProperties.class);
    when(properties.timeout())
        .thenReturn(new AiProperties.Timeout(null, null, null, null, null, Duration.ofSeconds(5)));
    this.chat =
        new SpringAiTutorChat(
            model,
            new InMemoryChatMemoryRepository(),
            new PromptCatalog(
                new PathMatchingResourcePatternResolver(), PromptCatalog.DEFAULT_LOCATION),
            logger,
            properties);
  }

  @Test
  void emitsEachChunkIncludingWhitespaceThenDone() {
    model.enqueueStream(Flux.just("Try", " ", "the diagram."));
    assertThat(chat.reply(turn).collectList().block(Duration.ofSeconds(5)))
        .containsExactly(
            new ChatChunk.Token("Try"),
            new ChatChunk.Token(" "),
            new ChatChunk.Token("the diagram."),
            new ChatChunk.Done(List.of()));
  }
}
