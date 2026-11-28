package io.github.samarthshubham.tutor.cms.service;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import io.github.samarthshubham.tutor.ai.api.ContentIndexer;
import io.github.samarthshubham.tutor.ai.api.IndexResult;
import io.github.samarthshubham.tutor.ai.api.InvalidModelOutputException;
import io.github.samarthshubham.tutor.ai.api.LessonContent;
import io.github.samarthshubham.tutor.cms.api.LessonArchived;
import io.github.samarthshubham.tutor.cms.api.LessonPublished;
import io.github.samarthshubham.tutor.cms.api.LessonQuery;
import io.github.samarthshubham.tutor.cms.api.PublishedLesson;
import io.github.samarthshubham.tutor.common.api.AiUnavailableException;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class LessonIndexingListenerTest {

  private final LessonQuery lessons = mock(LessonQuery.class);
  private final LessonIndexStore indexes = mock(LessonIndexStore.class);
  private final ContentIndexer indexer = mock(ContentIndexer.class);
  private final LessonIndexingListener listener =
      new LessonIndexingListener(
          Runnable::run, new LessonIndexingWorker(lessons, indexes, indexer), indexes);
  private final UUID lesson = UUID.randomUUID();
  private final UUID course = UUID.randomUUID();
  private final UUID topic = UUID.randomUUID();

  @Test
  void indexesOnlyTheCurrentPublicationSnapshot() {
    currentVersion();
    var content = new LessonContent(lesson, 2, "Published", course, topic, "Published text.");
    when(indexer.index(content)).thenReturn(new IndexResult(3));

    listener.published(new LessonPublished(lesson, 1, course, topic));
    verifyNoInteractions(indexes, indexer);
    listener.published(new LessonPublished(lesson, 2, course, topic));

    var ordered = inOrder(indexes, indexer);
    ordered.verify(indexes).start(lesson, 2);
    ordered.verify(indexer).index(content);
    ordered.verify(indexes).indexed(lesson, 2, 3);
  }

  @Test
  void setsSafeFailureMessages() {
    currentVersion();
    var retry = new LessonReindexRequested(lesson, 2);
    when(indexer.index(any()))
        .thenThrow(
            new AiUnavailableException("The model timed out", new RuntimeException("private")))
        .thenThrow(new InvalidModelOutputException("invalid response"))
        .thenThrow(new IllegalStateException("private"));

    listener.reindex(retry);
    listener.reindex(retry);
    listener.reindex(retry);

    verify(indexes).failed(lesson, 2, "The model timed out");
    verify(indexes).failed(lesson, 2, "The embedding response was invalid");
    verify(indexes).failed(lesson, 2, "Lesson indexing failed");
  }

  @Test
  void removesArchivedVectorsAndRecoversStaleStatuses() {
    listener.archived(new LessonArchived(lesson));
    listener.recover();
    verify(indexer).remove(lesson);
    verify(indexes).remove(lesson);
    verify(indexes).failStale();
  }

  private void currentVersion() {
    when(lessons.findPublished(lesson))
        .thenReturn(
            Optional.of(
                new PublishedLesson(lesson, 2, "Published", course, topic, "Published text.")));
  }
}
