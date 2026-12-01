package io.github.samarthshubham.tutor.practice.api;

import java.util.List;
import java.util.UUID;

public interface AdaptivePlanner {
  record PlannedSlot(UUID topicId, int difficulty) {}

  List<PlannedSlot> plan(UUID studentId, UUID courseId, int questionCount);
}
