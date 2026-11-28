package io.github.samarthshubham.tutor.practice.service;

import static org.mockito.Mockito.*;

import io.github.samarthshubham.tutor.ai.api.AnswerGrader;
import io.github.samarthshubham.tutor.practice.api.AttemptSubmitted;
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
}
