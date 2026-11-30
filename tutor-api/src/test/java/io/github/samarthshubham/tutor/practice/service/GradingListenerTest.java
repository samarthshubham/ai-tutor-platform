package io.github.samarthshubham.tutor.practice.service;

import static org.mockito.Mockito.*;

import io.github.samarthshubham.tutor.ai.api.AnswerGrader;
import io.github.samarthshubham.tutor.ai.api.CriterionScore;
import io.github.samarthshubham.tutor.ai.api.GradingRequest;
import io.github.samarthshubham.tutor.ai.api.GradingResult;
import io.github.samarthshubham.tutor.ai.api.RubricItem;
import io.github.samarthshubham.tutor.practice.api.AttemptSubmitted;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.core.task.*;

class GradingListenerTest {
  @Test
  void rejectedWorkMarksTheAttemptFailedWithoutCallingTheGrader() {
    var store = mock(SubmitService.class);
    var grader = mock(AnswerGrader.class);
    TaskExecutor full =
        task -> {
          throw new TaskRejectedException("Full");
        };
    var event = new AttemptSubmitted(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID());
    new GradingListener(full, store, grader).submitted(event);
    verify(store).fail(event.attemptId());
    verifyNoInteractions(grader);
  }

  @Test
  void gradesTheSubmittedAnswerThenCompletesTheAttempt() {
    var store = mock(SubmitService.class);
    var grader = mock(AnswerGrader.class);
    var event = new AttemptSubmitted(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID());
    var request =
        new GradingRequest(
            event.studentId(),
            UUID.randomUUID(),
            null,
            "How do roots help a plant?",
            "Roots absorb water and anchor the plant.",
            List.of(new RubricItem("Root function", 2)),
            "Roots take in water.");
    var result =
        new GradingResult(
            50,
            List.of(new CriterionScore("Root function", 1, 2, "Identifies water uptake.")),
            "You identified water uptake. Include how roots hold the plant in place.",
            List.of(),
            "grading.v1",
            "fake");
    when(store.work(event)).thenReturn(Optional.of(request));
    when(grader.grade(request)).thenReturn(result);

    new GradingListener(Runnable::run, store, grader).submitted(event);

    var ordered = inOrder(store, grader);
    ordered.verify(store).work(event);
    ordered.verify(grader).grade(request);
    ordered.verify(store).complete(event, result);
    verify(store, never()).fail(any());
  }
}
