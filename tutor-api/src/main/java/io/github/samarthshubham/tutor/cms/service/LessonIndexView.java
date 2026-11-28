package io.github.samarthshubham.tutor.cms.service;

import java.time.Instant;
import java.util.UUID;

public record LessonIndexView(
    UUID lessonId,
    Integer version,
    Status status,
    int chunkCount,
    Instant indexedAt,
    String error) {

  public enum Status {
    NOT_INDEXED,
    INDEXING,
    INDEXED,
    FAILED
  }

  static LessonIndexView notIndexed(UUID lessonId, Integer version) {
    return new LessonIndexView(lessonId, version, Status.NOT_INDEXED, 0, null, null);
  }
}
