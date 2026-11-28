package io.github.samarthshubham.tutor.ai.api;

import java.util.Set;
import java.util.UUID;

public record SearchQuery(String text, Set<UUID> courseIds, UUID lessonId, int topK) {

  public SearchQuery {
    if (courseIds == null || courseIds.isEmpty()) {
      throw new IllegalArgumentException("Search requires at least one course");
    }
    courseIds = Set.copyOf(courseIds);
  }
}
