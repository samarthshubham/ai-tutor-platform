package io.github.samarthshubham.tutor.practice.service;

import io.github.samarthshubham.tutor.ai.api.AnswerGrader;
import io.github.samarthshubham.tutor.practice.api.AttemptSubmitted;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.task.TaskExecutor;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
class GradingListener {
  private static final Logger LOG = LoggerFactory.getLogger(GradingListener.class);
  private final TaskExecutor executor;
  private final SubmitService store;
  private final AnswerGrader grader;

  GradingListener(
      @Qualifier("gradingExecutor") TaskExecutor executor,
      SubmitService store,
      AnswerGrader grader) {
    this.executor = executor;
    this.store = store;
    this.grader = grader;
  }

  @TransactionalEventListener
  public void submitted(AttemptSubmitted event) {
    try {
      executor.execute(() -> grade(event));
    } catch (TaskRejectedException ex) {
      store.fail(event.attemptId());
    }
  }

  private void grade(AttemptSubmitted event) {
    try {
      store.work(event).ifPresent(request -> store.complete(event, grader.grade(request)));
    } catch (RuntimeException ex) {
      LOG.warn(
          "Grading attempt {} failed with {}", event.attemptId(), ex.getClass().getSimpleName());
      store.fail(event.attemptId());
    }
  }

  @EventListener(ApplicationReadyEvent.class)
  public void recover() {
    store.failStale();
  }
}
