package io.github.samarthshubham.tutor.ai.generation;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import io.github.samarthshubham.tutor.ai.api.ExistingQuestions;
import io.github.samarthshubham.tutor.ai.api.GeneratedQuestion;
import io.github.samarthshubham.tutor.ai.api.GenerationRequest;
import io.github.samarthshubham.tutor.ai.api.InvalidModelOutputException;
import io.github.samarthshubham.tutor.ai.api.QuestionType;
import io.github.samarthshubham.tutor.ai.config.AiProperties;
import io.github.samarthshubham.tutor.ai.config.AiProperties.ModelRef;
import io.github.samarthshubham.tutor.ai.log.AiCallLogRepository;
import io.github.samarthshubham.tutor.ai.log.AiCallLogger;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.time.Clock;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.transaction.PlatformTransactionManager;

class DuplicateFilterTest {

  private final ExistingQuestions existing = mock(ExistingQuestions.class);
  private final EmbeddingModel embeddings = mock(EmbeddingModel.class);
  private final AiCallLogger logger =
      new AiCallLogger(
          mock(AiCallLogRepository.class),
          new AiProperties(null, new ModelRef("fake", "fake"), null, null, null),
          new SimpleMeterRegistry(),
          Clock.systemUTC(),
          mock(PlatformTransactionManager.class));
  private final GenerationRequest request =
      new GenerationRequest(
          UUID.randomUUID(),
          UUID.randomUUID(),
          UUID.randomUUID(),
          "Light",
          QuestionType.SHORT,
          1,
          4);
  private final DuplicateFilter filter = new DuplicateFilter(existing, embeddings, logger, 1);

  @Test
  void excludesExistingAndEarlierStemsAtTheThresholdAndReturnsEmbeddingForKeptQuestions() {
    var existingDuplicate = question("existing duplicate");
    var firstUnique = question("first unique");
    var batchDuplicate = question("batch duplicate");
    var secondUnique = question("second unique");
    var keptVector = vector(1);
    when(existing.stemEmbeddings(request.courseId(), request.topicName()))
        .thenReturn(List.of(vector(0)));
    when(embeddings.embed(
            List.of("existing duplicate", "first unique", "batch duplicate", "second unique")))
        .thenReturn(List.of(vector(0), keptVector, vector(1), vector(2)));

    var result =
        filter.removeDuplicates(
            List.of(existingDuplicate, firstUnique, batchDuplicate, secondUnique), request);

    verify(existing).stemEmbeddings(request.courseId(), request.topicName());
    assertThat(result.skippedDuplicates()).isEqualTo(2);
    assertThat(result.questions())
        .extracting(GeneratedQuestion::stem)
        .containsExactly("first unique", "second unique");
    assertThat(result.questions().getFirst().stemEmbedding()).containsExactly(keptVector);
  }

  @Test
  void rejectsIncompleteOrInvalidEmbeddingOutput() {
    when(embeddings.embed(List.of("question stem"))).thenReturn(List.of(), List.of(new float[768]));
    var questions = List.of(question("question stem"));
    assertThatThrownBy(() -> filter.removeDuplicates(questions, request))
        .isInstanceOf(InvalidModelOutputException.class);
    assertThatThrownBy(() -> filter.removeDuplicates(questions, request))
        .isInstanceOf(InvalidModelOutputException.class);
  }

  private static GeneratedQuestion question(String stem) {
    return new GeneratedQuestion(stem, QuestionType.SHORT, null, null, null, null, List.of());
  }

  private static float[] vector(int index) {
    float[] vector = new float[768];
    vector[index] = 1;
    return vector;
  }
}
