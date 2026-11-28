package io.github.samarthshubham.tutor.ai.api;

import java.util.UUID;

public interface ContentIndexer {
  IndexResult index(LessonContent lesson);

  void remove(UUID lessonId);
}
