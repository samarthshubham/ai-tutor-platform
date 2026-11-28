package io.github.samarthshubham.tutor.cms.service;

import io.github.samarthshubham.tutor.ai.api.ContentIndexer;
import io.github.samarthshubham.tutor.ai.api.InvalidModelOutputException;
import io.github.samarthshubham.tutor.ai.api.LessonContent;
import io.github.samarthshubham.tutor.cms.api.LessonArchived;
import io.github.samarthshubham.tutor.cms.api.LessonPublished;
import io.github.samarthshubham.tutor.cms.api.LessonQuery;
import io.github.samarthshubham.tutor.cms.api.PublishedLesson;
import io.github.samarthshubham.tutor.common.api.AiUnavailableException;
import java.util.UUID;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
class LessonIndexingListener {

  private final LessonQuery lessons;
  private final LessonIndexStore indexes;
  private final ContentIndexer indexer;

  LessonIndexingListener(LessonQuery lessons, LessonIndexStore indexes, ContentIndexer indexer) {
    this.lessons = lessons;
    this.indexes = indexes;
    this.indexer = indexer;
  }

  @Async("lessonIndexExecutor")
  @TransactionalEventListener
  public void published(LessonPublished event) {
    index(event.lessonId(), event.version());
  }

  @Async("lessonIndexExecutor")
  @TransactionalEventListener
  public void reindex(LessonReindexRequested event) {
    index(event.lessonId(), event.version());
  }

  @Async("lessonIndexExecutor")
  @Transactional(propagation = Propagation.REQUIRES_NEW)
  @TransactionalEventListener
  public void archived(LessonArchived event) {
    indexer.remove(event.lessonId());
    indexes.remove(event.lessonId());
  }

  @EventListener(ApplicationReadyEvent.class)
  public void recover() {
    indexes.failStale();
  }

  private void index(UUID id, int version) {
    lessons.findPublished(id).filter(lesson -> lesson.version() == version).ifPresent(this::index);
  }

  private void index(PublishedLesson lesson) {
    UUID id = lesson.lessonId();
    int version = lesson.version();
    indexes.start(id, version);
    try {
      int chunks =
          indexer
              .index(
                  new LessonContent(
                      id,
                      version,
                      lesson.title(),
                      lesson.courseId(),
                      lesson.topicId(),
                      lesson.bodyMarkdown()))
              .chunkCount();
      indexes.indexed(id, version, chunks);
    } catch (AiUnavailableException e) {
      indexes.failed(id, version, e.getMessage());
    } catch (InvalidModelOutputException e) {
      indexes.failed(id, version, "The embedding response was invalid");
    } catch (RuntimeException e) {
      indexes.failed(id, version, "Lesson indexing failed");
    }
  }
}
