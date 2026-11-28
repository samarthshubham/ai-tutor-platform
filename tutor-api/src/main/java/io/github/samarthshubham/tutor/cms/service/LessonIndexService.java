package io.github.samarthshubham.tutor.cms.service;

import io.github.samarthshubham.tutor.cms.api.LessonIndexQuery;
import io.github.samarthshubham.tutor.cms.api.LessonRef;
import io.github.samarthshubham.tutor.cms.api.LessonStatus;
import io.github.samarthshubham.tutor.common.api.ConflictException;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class LessonIndexService implements LessonIndexQuery {

  private final LessonService lessons;
  private final LessonIndexStore indexes;
  private final ApplicationEventPublisher events;

  LessonIndexService(
      LessonService lessons, LessonIndexStore indexes, ApplicationEventPublisher events) {
    this.lessons = lessons;
    this.indexes = indexes;
    this.events = events;
  }

  @Transactional(readOnly = true)
  public LessonIndexView status(CurrentUser user, UUID lessonId) {
    LessonRef lesson = lessons.managedRef(user, lessonId);
    return indexes.status(lessonId, version(lesson));
  }

  @Override
  @Transactional(readOnly = true)
  public boolean isIndexed(UUID lessonId, int publishedVersion) {
    return indexes.status(lessonId, publishedVersion).status() == LessonIndexView.Status.INDEXED;
  }

  @Transactional
  public void reindex(CurrentUser user, UUID lessonId) {
    LessonRef lesson = lessons.managedRef(user, lessonId);
    Integer version = version(lesson);
    if (version == null) {
      throw new ConflictException("The lesson has no published version to index");
    }
    events.publishEvent(new LessonReindexRequested(lessonId, version));
  }

  private static Integer version(LessonRef lesson) {
    return lesson.status() == LessonStatus.ARCHIVED ? null : lesson.publishedVersion();
  }
}
