package io.github.samarthshubham.tutor.cms.service;

import io.github.samarthshubham.tutor.ai.api.ContentIndexer;
import io.github.samarthshubham.tutor.ai.api.InvalidModelOutputException;
import io.github.samarthshubham.tutor.ai.api.LessonContent;
import io.github.samarthshubham.tutor.cms.api.LessonQuery;
import io.github.samarthshubham.tutor.cms.api.PublishedLesson;
import io.github.samarthshubham.tutor.common.api.AiUnavailableException;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Component
class LessonIndexingWorker {

  private final LessonQuery lessons;
  private final LessonIndexStore indexes;
  private final ContentIndexer indexer;

  LessonIndexingWorker(LessonQuery lessons, LessonIndexStore indexes, ContentIndexer indexer) {
    this.lessons = lessons;
    this.indexes = indexes;
    this.indexer = indexer;
  }

  @Transactional(propagation = Propagation.REQUIRES_NEW)
  public void archive(UUID id) {
    indexer.remove(id);
    indexes.remove(id);
  }

  void index(UUID id, int version) {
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
