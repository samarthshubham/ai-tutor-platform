package io.github.samarthshubham.tutor.cms.service;

import io.github.samarthshubham.tutor.cms.api.LessonArchived;
import io.github.samarthshubham.tutor.cms.api.LessonPublished;
import java.util.Queue;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedQueue;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.task.TaskExecutor;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
class LessonIndexingListener {

  private record IndexRequest(UUID lessonId, int version) {}

  private final Set<IndexRequest> pending = ConcurrentHashMap.newKeySet();
  private final Queue<UUID> archives = new ConcurrentLinkedQueue<>();
  private final TaskExecutor executor;
  private final LessonIndexingWorker worker;
  private final LessonIndexStore indexes;

  LessonIndexingListener(
      @Qualifier("lessonIndexExecutor") TaskExecutor executor,
      LessonIndexingWorker worker,
      LessonIndexStore indexes) {
    this.executor = executor;
    this.worker = worker;
    this.indexes = indexes;
  }

  @TransactionalEventListener
  public void published(LessonPublished event) {
    enqueue(event.lessonId(), event.version());
  }

  @TransactionalEventListener
  public void reindex(LessonReindexRequested event) {
    enqueue(event.lessonId(), event.version());
  }

  @TransactionalEventListener
  public void archived(LessonArchived event) {
    archives.add(event.lessonId());
    try {
      executor.execute(this::drainArchives);
    } catch (TaskRejectedException ignored) {
      // A full executor already has work that will drain archives on the same worker.
    }
  }

  @EventListener(ApplicationReadyEvent.class)
  public void recover() {
    indexes.failStale();
  }

  private void enqueue(UUID id, int version) {
    var request = new IndexRequest(id, version);
    if (!pending.add(request)) {
      return;
    }
    try {
      executor.execute(() -> {
        try {
          worker.index(id, version);
        } finally {
          pending.remove(request);
          drainArchives();
        }
      });
    } catch (TaskRejectedException rejected) {
      try {
        indexes.reject(id, version);
      } finally {
        pending.remove(request);
      }
    }
  }

  private void drainArchives() {
    UUID id;
    while ((id = archives.poll()) != null) {
      worker.archive(id);
    }
  }
}
