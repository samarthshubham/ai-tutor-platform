package io.github.samarthshubham.tutor.ai.generation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import io.github.samarthshubham.tutor.ai.api.ContentChunk;
import io.github.samarthshubham.tutor.ai.api.GeneratedQuestion;
import io.github.samarthshubham.tutor.ai.api.GenerationRequest;
import io.github.samarthshubham.tutor.ai.api.InvalidModelOutputException;
import io.github.samarthshubham.tutor.ai.api.QuestionType;
import io.github.samarthshubham.tutor.ai.config.AiProperties;
import io.github.samarthshubham.tutor.ai.config.AiProperties.ModelRef;
import io.github.samarthshubham.tutor.ai.fake.FakeChatModel;
import io.github.samarthshubham.tutor.ai.fake.FakeEmbeddingModel;
import io.github.samarthshubham.tutor.ai.log.AiCallLog;
import io.github.samarthshubham.tutor.ai.log.AiCallLogRepository;
import io.github.samarthshubham.tutor.ai.log.AiCallLogger;
import io.github.samarthshubham.tutor.ai.log.AiCallOutcome;
import io.github.samarthshubham.tutor.ai.prompt.PromptCatalog;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.time.Clock;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.transaction.PlatformTransactionManager;

class SpringAiQuestionGeneratorRepairTest {

  private static final UUID CHUNK = UUID.randomUUID();
  private static final UUID LESSON = UUID.randomUUID();
  private static final String FIRST = "Explain how leaves capture sunlight.";
  private static final String SECOND = "Which material transports water?";
  private static final String THIRD = "Where are roots found?";

  private final AiCallLogRepository repository = mock(AiCallLogRepository.class);
  private final FakeChatModel chat = spy(new FakeChatModel());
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
          query ->
              List.of(
                  new ContentChunk(
                      CHUNK, LESSON, "Plants", UUID.randomUUID(), "Leaves capture sunlight.", 0.9)),
          ChatClient.create(chat),
          logger,
          new PromptCatalog(
              new PathMatchingResourcePatternResolver(), PromptCatalog.DEFAULT_LOCATION),
          properties,
          new DuplicateFilter(
              (course, topic) -> List.of(), new FakeEmbeddingModel(), logger, 0.92));
  private final GenerationRequest request =
      new GenerationRequest(
          UUID.randomUUID(), UUID.randomUUID(), LESSON, "Plants", QuestionType.SHORT, 1, 2);

  @Test
  void repairsOnceAndPassesValidationMessagesOriginalTextAndGrounding() {
    chat.enqueue(batch(question("short", CHUNK), question(SECOND, UUID.randomUUID())));
    chat.enqueue(batch(question(FIRST, CHUNK), question(SECOND, CHUNK)));

    var result = generator.generate(request);

    List<Prompt> prompts = prompts(2);
    assertThat(prompts.getLast().getSystemMessage().getText())
        .contains(
            "Question 1: Provide a stem of 10 to 2000 characters.",
            "Question 2: Cite at least one supplied lesson chunk",
            "<previous_output>",
            "short",
            "<lesson_content>",
            CHUNK.toString());
    assertThat(result.promptVersion()).isEqualTo("question-repair.v1");
    assertThat(result.questions())
        .extracting(GeneratedQuestion::stem)
        .containsExactly(FIRST, SECOND);
    assertThat(outcomes(3))
        .containsExactly(AiCallOutcome.INVALID_OUTPUT, AiCallOutcome.OK, AiCallOutcome.OK);
  }

  @Test
  void keepsValidQuestionsFromPartialRepairAfterShortFirstBatch() {
    chat.enqueue(batch(question(FIRST, CHUNK)));
    chat.enqueue(batch(question(FIRST, CHUNK), "{\"type\":\"UNSUPPORTED\"}"));

    assertThat(generator.generate(request).questions())
        .extracting(GeneratedQuestion::stem)
        .containsExactly(FIRST);
    assertThat(prompts(2).getLast().getSystemMessage().getText())
        .contains("Return 2 valid questions.");
    assertThat(outcomes(3))
        .containsExactly(AiCallOutcome.INVALID_OUTPUT, AiCallOutcome.OK, AiCallOutcome.OK);
  }

  @Test
  void failsAfterAnUnusableRepairWithoutAnotherCall() {
    chat.enqueue(batch(question(FIRST, UUID.randomUUID())));
    chat.enqueue(batch(question(SECOND, UUID.randomUUID())));

    assertThatThrownBy(() -> generator.generate(request))
        .isInstanceOf(InvalidModelOutputException.class);
    prompts(2);
    assertThat(outcomes(2))
        .containsExactly(AiCallOutcome.INVALID_OUTPUT, AiCallOutcome.INVALID_OUTPUT);
  }

  @Test
  void trimsExtraValidQuestionsAndUsesOneChatCall() {
    chat.enqueue(batch(question(FIRST, CHUNK), question(SECOND, CHUNK), question(THIRD, CHUNK)));

    assertThat(generator.generate(request).questions())
        .extracting(GeneratedQuestion::stem)
        .containsExactly(FIRST, SECOND);
    prompts(1);
    assertThat(outcomes(2)).containsExactly(AiCallOutcome.OK, AiCallOutcome.OK);
  }

  private List<Prompt> prompts(int count) {
    ArgumentCaptor<Prompt> calls = ArgumentCaptor.forClass(Prompt.class);
    verify(chat, times(count)).call(calls.capture());
    return calls.getAllValues();
  }

  private List<AiCallOutcome> outcomes(int count) {
    ArgumentCaptor<AiCallLog> rows = ArgumentCaptor.forClass(AiCallLog.class);
    verify(repository, times(count)).save(rows.capture());
    return rows.getAllValues().stream().map(AiCallLog::getOutcome).toList();
  }

  private static String batch(String... questions) {
    return "{\"questions\":[" + String.join(",", questions) + "]}";
  }

  private static String question(String stem, UUID chunk) {
    return """
    {"type":"SHORT","stem":"%s","referenceAnswer":"An answer",
    "rubric":[{"criterion":"Names the details","maxPoints":2}],"sourceChunkIds":["%s"]}
    """
        .formatted(stem, chunk);
  }
}
