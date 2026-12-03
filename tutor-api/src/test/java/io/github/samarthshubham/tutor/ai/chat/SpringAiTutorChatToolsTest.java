package io.github.samarthshubham.tutor.ai.chat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import io.github.samarthshubham.tutor.ai.api.ChatChunk;
import io.github.samarthshubham.tutor.ai.api.ChatSource;
import io.github.samarthshubham.tutor.ai.api.ChatTurn;
import io.github.samarthshubham.tutor.ai.api.ContentChunk;
import io.github.samarthshubham.tutor.ai.api.ContentSearch;
import io.github.samarthshubham.tutor.ai.api.RecentAttempt;
import io.github.samarthshubham.tutor.ai.api.SearchQuery;
import io.github.samarthshubham.tutor.ai.api.StudentContextProvider;
import io.github.samarthshubham.tutor.ai.api.WeakTopic;
import io.github.samarthshubham.tutor.ai.config.AiProperties;
import io.github.samarthshubham.tutor.ai.config.AiProperties.ModelRef;
import io.github.samarthshubham.tutor.ai.fake.FakeChatModel;
import io.github.samarthshubham.tutor.ai.log.AiCallLogRepository;
import io.github.samarthshubham.tutor.ai.log.AiCallLogger;
import io.github.samarthshubham.tutor.ai.prompt.PromptCatalog;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.memory.InMemoryChatMemoryRepository;
import org.springframework.ai.chat.memory.MessageWindowChatMemory;
import org.springframework.ai.chat.messages.AssistantMessage.ToolCall;
import org.springframework.ai.chat.messages.ToolResponseMessage;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.transaction.PlatformTransactionManager;
import reactor.core.publisher.Flux;

class SpringAiTutorChatToolsTest {
  private final ChatTurn turn =
      new ChatTurn(
          UUID.randomUUID(),
          UUID.randomUUID(),
          UUID.randomUUID(),
          "What should I revise?",
          List.of(),
          "Botany");
  private final FakeChatModel model = new FakeChatModel();
  private final ContentSearch search = mock(ContentSearch.class);
  private final StudentContextProvider progress = mock(StudentContextProvider.class);
  private final AiCallLogRepository calls = mock(AiCallLogRepository.class);
  private final SimpleMeterRegistry meters = new SimpleMeterRegistry();
  private final SpringAiTutorChat chat;

  SpringAiTutorChatToolsTest() {
    var properties =
        new AiProperties(
            new ModelRef("fake", "fake"),
            null,
            null,
            null,
            new AiProperties.Timeout(null, null, null, null, null, Duration.ofSeconds(5)));
    chat =
        new SpringAiTutorChat(
            model,
            MessageWindowChatMemory.builder()
                .chatMemoryRepository(new InMemoryChatMemoryRepository())
                .build(),
            new PromptCatalog(
                new PathMatchingResourcePatternResolver(), PromptCatalog.DEFAULT_LOCATION),
            new AiCallLogger(
                calls,
                properties,
                meters,
                Clock.systemUTC(),
                mock(PlatformTransactionManager.class)),
            properties,
            search,
            progress,
            meters,
            mock(AnswerLeakGuard.class, invocation -> invocation.getArgument(0)));
  }

  @Test
  void streamsTheAnswerAfterPassingAllThreeToolResultsToTheModel() {
    UUID lessonId = UUID.randomUUID();
    when(search.search(new SearchQuery("leaf", Set.of(turn.courseId()), null, 4)))
        .thenReturn(
            List.of(
                new ContentChunk(
                    UUID.randomUUID(),
                    lessonId,
                    "Leaves",
                    UUID.randomUUID(),
                    "Chlorophyll absorbs light.",
                    1)));
    when(progress.weakTopics(turn.studentId(), turn.courseId()))
        .thenReturn(List.of(new WeakTopic("Leaves", 0.25)));
    when(progress.recentAttempts(turn.studentId(), turn.courseId(), 5))
        .thenReturn(
            List.of(new RecentAttempt("Describe chlorophyll.", "Leaves", 40, Instant.EPOCH)));
    model.enqueueToolCalls(
        new ToolCall("1", "function", "searchCourseContent", "{\"query\":\"leaf\"}"),
        new ToolCall("2", "function", "getMyWeakTopics", "{}"),
        new ToolCall("3", "function", "getMyRecentAttempts", "{}"));
    model.enqueueStream(Flux.just("Review ", "chlorophyll."));

    assertThat(reply())
        .containsExactly(
            new ChatChunk.Token("Review "),
            new ChatChunk.Token("chlorophyll."),
            new ChatChunk.Done(List.of(new ChatSource(lessonId, "Leaves"))));
    assertThat(toolResponses())
        .satisfiesExactly(
            source ->
                assertThat(source.responseData())
                    .contains("<lesson_content>Chlorophyll absorbs light.</lesson_content>"),
            topics -> assertThat(topics.responseData()).contains("\"masteryPercent\":25.0"),
            attempts ->
                assertThat(attempts.responseData())
                    .contains("Describe chlorophyll.", "\"score\":40.0"));
    for (String tool : List.of("searchCourseContent", "getMyWeakTopics", "getMyRecentAttempts")) {
      assertThat(meters.get("tutor.ai.tool.calls").tag("tool", tool).counter().count())
          .isEqualTo(1);
    }
    verify(calls).save(org.mockito.ArgumentMatchers.any());
    assertThat(chat.history(turn.conversationId())).hasSize(2);
    model.enqueueStream(Flux.just("Use the notes."));
    assertThat(reply()).endsWith(new ChatChunk.Done(List.of()));
  }

  @Test
  void givesTheModelASafeErrorAndContinuesIfAToolThrows() {
    when(progress.weakTopics(turn.studentId(), turn.courseId()))
        .thenThrow(new IllegalStateException("Private data source error"));
    model.enqueueToolCalls(new ToolCall("1", "function", "getMyWeakTopics", "{}"));
    model.enqueueStream(Flux.just("Review your notes."));

    assertThat(reply())
        .containsExactly(new ChatChunk.Token("Review your notes."), new ChatChunk.Done(List.of()));
    assertThat(toolResponses())
        .singleElement()
        .satisfies(response ->
            assertThat(response.responseData())
                .isEqualTo("Tool unavailable. Continue without its result."));
    assertThat(meters.get("tutor.ai.tool.calls").tag("tool", "getMyWeakTopics").counter().count())
        .isEqualTo(1);
  }

  private List<ChatChunk> reply() {
    return chat.reply(turn).collectList().block(Duration.ofSeconds(10));
  }

  private List<ToolResponseMessage.ToolResponse> toolResponses() {
    return model.lastStreamMessages().stream()
        .filter(ToolResponseMessage.class::isInstance)
        .map(ToolResponseMessage.class::cast)
        .flatMap(message -> message.getResponses().stream())
        .toList();
  }
}
