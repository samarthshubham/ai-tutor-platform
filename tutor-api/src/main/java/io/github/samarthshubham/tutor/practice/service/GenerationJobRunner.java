package io.github.samarthshubham.tutor.practice.service;

import io.github.samarthshubham.tutor.ai.api.InvalidModelOutputException;
import io.github.samarthshubham.tutor.ai.api.QuestionGenerator;
import io.github.samarthshubham.tutor.common.api.AiUnavailableException;
import io.github.samarthshubham.tutor.common.api.ConflictException;
import java.util.UUID;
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
class GenerationJobRunner {

  private static final Logger LOG = LoggerFactory.getLogger(GenerationJobRunner.class);
  private final TaskExecutor executor;
  private final GenerationJobStore store;
  private final QuestionGenerator generator;

  GenerationJobRunner(
      @Qualifier("questionGenerationExecutor") TaskExecutor executor,
      GenerationJobStore store,
      QuestionGenerator generator) {
    this.executor = executor;
    this.store = store;
    this.generator = generator;
  }

  @TransactionalEventListener
  public void requested(GenerationJobRequested event) {
    enqueue(event.id());
  }

  @EventListener(ApplicationReadyEvent.class)
  public void recover() {
    store.recover().forEach(this::enqueue);
  }

  private void enqueue(UUID id) {
    try {
      executor.execute(() -> run(id));
    } catch (TaskRejectedException e) {
      store.fail(id, "The generation queue is full. Start another job shortly.");
    }
  }

  private void run(UUID id) {
    try {
      store
          .claim(id)
          .ifPresent(work -> {
            var result = generator.generate(work.request());
            store.complete(id, work.lessonVersion(), result);
          });
    } catch (AiUnavailableException e) {
      store.fail(id, "Question generation is temporarily unavailable. Start another job.");
    } catch (InvalidModelOutputException e) {
      store.fail(id, "No valid questions were generated. Start another job.");
    } catch (ConflictException e) {
      store.fail(id, e.getMessage());
    } catch (RuntimeException e) {
      LOG.warn("Generation job {} failed with {}", id, e.getClass().getSimpleName());
      store.fail(id, "Question generation failed. Start another job.");
    }
  }
}
