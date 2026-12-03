package io.github.samarthshubham.tutor.ai.chat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

import io.github.samarthshubham.tutor.ai.api.AiFeature;
import io.github.samarthshubham.tutor.ai.api.ChatChunk;
import io.github.samarthshubham.tutor.ai.api.ChatTurn;
import io.github.samarthshubham.tutor.ai.api.ContentSearch;
import io.github.samarthshubham.tutor.ai.api.StudentContextProvider;
import io.github.samarthshubham.tutor.ai.config.AiProperties;
import io.github.samarthshubham.tutor.ai.config.AiProperties.ModelRef;
import io.github.samarthshubham.tutor.ai.fake.FakeChatModel;
import io.github.samarthshubham.tutor.ai.log.AiCallLog;
import io.github.samarthshubham.tutor.ai.log.AiCallLogRepository;
import io.github.samarthshubham.tutor.ai.log.AiCallLogger;
import io.github.samarthshubham.tutor.ai.log.AiCallOutcome;
import io.github.samarthshubham.tutor.ai.prompt.PromptCatalog;
import io.github.samarthshubham.tutor.common.api.AiUnavailableException;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.ai.chat.memory.InMemoryChatMemoryRepository;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.transaction.PlatformTransactionManager;
import reactor.core.publisher.Flux;

class SpringAiTutorChatTest {
  private final FakeChatModel model = new FakeChatModel();
  private final UUID user = UUID.randomUUID();
  private final ChatTurn turn =
      new ChatTurn(
          UUID.randomUUID(), user, UUID.randomUUID(), "Why do roots branch?", List.of(), "Botany");
  private final AiCallLogRepository repository = mock(AiCallLogRepository.class);
  private final SpringAiTutorChat chat;

  SpringAiTutorChatTest() {
    var properties =
        new AiProperties(
            new ModelRef("fake", "fake"),
            null,
            null,
            null,
            new AiProperties.Timeout(null, null, null, null, null, Duration.ofMillis(250)));
    var logger =
        new AiCallLogger(
            repository,
            properties,
            new SimpleMeterRegistry(),
            Clock.systemUTC(),
            mock(PlatformTransactionManager.class));
    this.chat =
        new SpringAiTutorChat(
            model,
            new InMemoryChatMemoryRepository(),
            new PromptCatalog(
                new PathMatchingResourcePatternResolver(), PromptCatalog.DEFAULT_LOCATION),
            logger,
            properties,
            mock(ContentSearch.class),
            mock(StudentContextProvider.class),
            new SimpleMeterRegistry(),
            mock(AnswerLeakGuard.class, invocation -> invocation.getArgument(0)));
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

  @Test
  void timesOutWhenTheFirstTextNeverArrives() {
    model.enqueueStream(Flux.never());
    assertUnavailable(AiCallOutcome.TIMEOUT);
  }

  @ParameterizedTest
  @ValueSource(strings = {"", "   "})
  void rejectsAStreamThatCompletesWithoutText(String text) {
    model.enqueueStream(text.isEmpty() ? Flux.empty() : Flux.just(text));
    assertUnavailable(AiCallOutcome.ERROR);
  }

  private void assertUnavailable(AiCallOutcome outcome) {
    assertThatThrownBy(() -> chat.reply(turn).collectList().block(Duration.ofSeconds(5)))
        .isInstanceOf(AiUnavailableException.class);
    var row = ArgumentCaptor.forClass(AiCallLog.class);
    verify(repository).save(row.capture());
    assertThat(row.getValue().getFeature()).isEqualTo(AiFeature.CHAT);
    assertThat(row.getValue().getOutcome()).isEqualTo(outcome);
  }
}
