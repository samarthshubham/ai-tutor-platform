package io.github.samarthshubham.tutor.practice.service;

import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import io.github.samarthshubham.tutor.ai.api.GenerationRequest;
import io.github.samarthshubham.tutor.ai.api.GenerationResult;
import io.github.samarthshubham.tutor.ai.api.InvalidModelOutputException;
import io.github.samarthshubham.tutor.ai.api.QuestionGenerator;
import io.github.samarthshubham.tutor.ai.api.QuestionType;
import io.github.samarthshubham.tutor.common.api.AiUnavailableException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.core.task.TaskRejectedException;

class GenerationJobRunnerTest {

  private static final UUID ID = UUID.randomUUID();
  private static final GenerationRequest REQUEST =
      new GenerationRequest(ID, ID, ID, "Energy", QuestionType.MCQ, 2, 1);
  private final GenerationJobStore store = mock(GenerationJobStore.class);
  private final QuestionGenerator generator = mock(QuestionGenerator.class);
  private final GenerationJobRunner runner =
      new GenerationJobRunner(Runnable::run, store, generator);

  @Test
  void claimsThenGeneratesThenStoresAndIgnoresAlreadyClaimedWork() {
    var result = new GenerationResult(List.of(), "question-generation.v1", "fake-chat", 1);
    when(store.claim(ID))
        .thenReturn(Optional.of(new GenerationJobStore.Claimed(REQUEST, 1)), Optional.empty());
    when(generator.generate(REQUEST)).thenReturn(result);

    runner.requested(new GenerationJobRequested(ID));
    runner.requested(new GenerationJobRequested(ID));

    var ordered = inOrder(store, generator);
    ordered.verify(store).claim(ID);
    ordered.verify(generator).generate(REQUEST);
    ordered.verify(store).complete(ID, 1, result);
    ordered.verify(store).claim(ID);
    ordered.verifyNoMoreInteractions();
  }

  @Test
  void unavailableModelAndInvalidOutputGetShortErrors() {
    when(store.claim(ID)).thenReturn(Optional.of(new GenerationJobStore.Claimed(REQUEST, 1)));
    when(generator.generate(REQUEST))
        .thenThrow(
            new AiUnavailableException("private error"),
            new InvalidModelOutputException("private output"));

    runner.requested(new GenerationJobRequested(ID));
    runner.requested(new GenerationJobRequested(ID));

    verify(store).fail(ID, "Question generation is temporarily unavailable. Start another job.");
    verify(store).fail(ID, "No valid questions were generated. Start another job.");
  }

  @Test
  void aFullQueueFailsTheJobWithoutCallingTheModel() {
    var full =
        new GenerationJobRunner(
            command -> {
              throw new TaskRejectedException("Full");
            },
            store,
            generator);
    full.requested(new GenerationJobRequested(ID));

    verify(store).fail(ID, "The generation queue is full. Start another job shortly.");
    verifyNoInteractions(generator);
  }
}
