package io.github.samarthshubham.tutor.ai.generation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import io.github.samarthshubham.tutor.ai.api.AiFeature;
import io.github.samarthshubham.tutor.ai.api.ContentChunk;
import io.github.samarthshubham.tutor.ai.api.ContentSearch;
import io.github.samarthshubham.tutor.ai.api.GenerationRequest;
import io.github.samarthshubham.tutor.ai.api.InvalidModelOutputException;
import io.github.samarthshubham.tutor.ai.api.QuestionType;
import io.github.samarthshubham.tutor.ai.api.SearchQuery;
import io.github.samarthshubham.tutor.ai.config.AiProperties;
import io.github.samarthshubham.tutor.ai.config.AiProperties.ModelRef;
import io.github.samarthshubham.tutor.ai.fake.FakeChatModel;
import io.github.samarthshubham.tutor.ai.fake.FakeEmbeddingModel;
import io.github.samarthshubham.tutor.ai.log.AiCallLog;
import io.github.samarthshubham.tutor.ai.log.AiCallLogRepository;
import io.github.samarthshubham.tutor.ai.log.AiCallLogger;
import io.github.samarthshubham.tutor.ai.log.AiCallOutcome;
import io.github.samarthshubham.tutor.ai.prompt.PromptCatalog;
import io.github.samarthshubham.tutor.common.api.AiUnavailableException;
import io.github.samarthshubham.tutor.common.api.ConflictException;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.net.SocketTimeoutException;
import java.time.Clock;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.web.client.ResourceAccessException;

class SpringAiQuestionGeneratorTest {

  private static final UUID USER = UUID.randomUUID();
  private static final UUID COURSE = UUID.randomUUID();
  private static final UUID LESSON = UUID.randomUUID();
  private static final UUID CHUNK = UUID.randomUUID();
  private static final SearchQuery SEARCH =
      new SearchQuery("Photosynthesis", Set.of(COURSE), LESSON, 6);

  private final ContentSearch search = mock(ContentSearch.class);
  private final AiCallLogRepository repository = mock(AiCallLogRepository.class);
  private final FakeChatModel chat = new FakeChatModel();
  private final AiProperties properties =
      new AiProperties(
          new ModelRef("fake", "fake"), new ModelRef("fake", "fake"), null, null, null);
  private final AiCallLogger logger =
      new AiCallLogger(
          repository,
          properties,
          new SimpleMeterRegistry(),
          Clock.systemUTC(),
          mock(PlatformTransactionManager.class));
  private final SpringAiQuestionGenerator generator =
      new SpringAiQuestionGenerator(
          search,
          ChatClient.create(chat),
          logger,
          new PromptCatalog(
              new PathMatchingResourcePatternResolver(), PromptCatalog.DEFAULT_LOCATION),
          properties,
          new DuplicateFilter(
              (course, topic) -> List.of(), new FakeEmbeddingModel(), logger, 0.92));

  @ParameterizedTest
  @EnumSource(QuestionType.class)
  void generatesTypedQuestionsFromOneChatCall(QuestionType type) {
    indexed();

    var result = generator.generate(request(type));

    verify(search).search(SEARCH);
    assertThat(result.promptVersion()).isEqualTo("question-generation.v1");
    assertThat(result.model()).isEqualTo("fake");
    assertThat(result.questions())
        .hasSize(2)
        .allSatisfy(question -> {
          assertThat(question.type()).isEqualTo(type);
          assertThat(question.sourceChunkIds()).containsExactly(CHUNK);
          if (type == QuestionType.MCQ) {
            assertThat(question.options()).hasSize(4);
            assertThat(question.correctOption()).isZero();
          } else {
            assertThat(question.referenceAnswer()).isNotBlank();
            assertThat(question.rubric()).hasSize(1);
            assertThat(question.correctOption()).isNull();
          }
        });
    AiCallLog row = savedRow(AiCallOutcome.OK);
    assertThat(row.getPromptTokens()).isPositive();
    assertThat(row.getCompletionTokens()).isPositive();
  }

  @Test
  void acceptsAFencedQuestionBatch() {
    indexed();
    chat.enqueue(
        """
        ```json
        {"questions":[{"type":"SHORT","stem":"What do leaves absorb?",
        "referenceAnswer":"Light","rubric":[{"criterion":"Names light","maxPoints":1}],
        "sourceChunkIds":["%s"]}]}
        ```
        """
            .formatted(CHUNK));

    var result =
        generator.generate(
            new GenerationRequest(
                USER, COURSE, LESSON, "Photosynthesis", QuestionType.SHORT, 2, 1));

    assertThat(result.questions())
        .singleElement()
        .satisfies(question -> {
          assertThat(question.stem()).isEqualTo("What do leaves absorb?");
          assertThat(question.type()).isEqualTo(QuestionType.SHORT);
          assertThat(question.rubric()).hasSize(1);
        });
    savedRow(AiCallOutcome.OK);
  }

  @ParameterizedTest
  @ValueSource(strings = {" ", "not JSON", "null", "{}", "{\"questions\":[]} extra"})
  void rejectsUnreadableBatchWithUsageAndSafeError(String output) {
    indexed();
    chat.enqueue(output);
    chat.enqueue(output);

    assertThatThrownBy(() -> generator.generate(request(QuestionType.SHORT)))
        .isInstanceOf(InvalidModelOutputException.class);

    ArgumentCaptor<AiCallLog> rows = ArgumentCaptor.forClass(AiCallLog.class);
    verify(repository, times(2)).save(rows.capture());
    assertThat(rows.getAllValues())
        .extracting(AiCallLog::getPromptVersion)
        .containsExactly("question-generation.v1", "question-repair.v1");
    assertThat(rows.getAllValues())
        .extracting(AiCallLog::getOutcome)
        .containsOnly(AiCallOutcome.INVALID_OUTPUT);
    AiCallLog row = rows.getAllValues().getFirst();
    assertThat(row.getPromptTokens()).isPositive();
    assertThat(row.getCompletionTokens()).isNotNull();
    assertThat(row.getError()).isEqualTo("INVALID_OUTPUT");
  }

  @Test
  void missingContentSkipsChat() {
    assertThatThrownBy(() -> generator.generate(request(QuestionType.SHORT)))
        .isInstanceOf(ConflictException.class)
        .hasMessage("lesson has no indexed content");

    verifyNoInteractions(repository);
  }

  @Test
  void timeoutIsReportedAndLoggedOnce() {
    indexed();
    chat.failNext(new ResourceAccessException("I/O", new SocketTimeoutException("Read timed out")));

    assertThatThrownBy(() -> generator.generate(request(QuestionType.SHORT)))
        .isInstanceOf(AiUnavailableException.class)
        .hasMessage("The model timed out");

    AiCallLog row = savedRow(AiCallOutcome.TIMEOUT);
    assertThat(row.getPromptTokens()).isNull();
  }

  private void indexed() {
    when(search.search(SEARCH))
        .thenReturn(
            List.of(
                new ContentChunk(
                    CHUNK, LESSON, "Leaves", UUID.randomUUID(), "Plants absorb light.", 0.9)));
  }

  private static GenerationRequest request(QuestionType type) {
    return new GenerationRequest(USER, COURSE, LESSON, "Photosynthesis", type, 2, 2);
  }

  private AiCallLog savedRow(AiCallOutcome outcome) {
    ArgumentCaptor<AiCallLog> rows = ArgumentCaptor.forClass(AiCallLog.class);
    verify(repository, times(outcome == AiCallOutcome.OK ? 2 : 1)).save(rows.capture());
    AiCallLog row = rows.getAllValues().getFirst();
    if (outcome == AiCallOutcome.OK) {
      assertThat(rows.getAllValues().getLast().getPromptVersion()).isNull();
    }
    assertThat(row.getFeature()).isEqualTo(AiFeature.QUESTION_GEN);
    assertThat(row.getPromptVersion()).isEqualTo("question-generation.v1");
    assertThat(row.getUserId()).isEqualTo(USER);
    assertThat(row.getOutcome()).isEqualTo(outcome);
    return row;
  }
}
