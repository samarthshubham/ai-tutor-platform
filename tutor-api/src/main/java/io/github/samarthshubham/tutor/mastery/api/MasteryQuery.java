package io.github.samarthshubham.tutor.mastery.api;

import java.util.Map;
import java.util.UUID;

public interface MasteryQuery {
  Map<UUID, Double> masteryByTopic(UUID studentId, UUID courseId);
}
