package io.github.samarthshubham.tutor.cms.api;

import java.util.UUID;

public interface LessonIndexQuery {
  boolean isIndexed(UUID lessonId, int publishedVersion);
}
