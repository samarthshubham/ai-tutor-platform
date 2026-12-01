package io.github.samarthshubham.tutor.practice.api;

import java.util.Map;
import java.util.UUID;

public interface AdaptiveAvailability {
  Map<UUID, Long> unattemptedByPublishedTopic(UUID studentId, UUID courseId);
}
