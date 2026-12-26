package io.github.samarthshubham.tutor.cms.api;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface LessonQuery {

  Optional<PublishedLesson> findPublished(UUID lessonId);

  Optional<LessonRef> findLesson(UUID lessonId);

  List<LessonRef> publishedSources(UUID courseId);

  List<UUID> lessonIdsOf(UUID courseId);
}
