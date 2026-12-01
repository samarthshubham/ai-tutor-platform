package io.github.samarthshubham.tutor.ai.api;

import java.util.List;
import java.util.UUID;

public interface StudentContextProvider {
  List<WeakTopic> weakTopics(UUID studentId, UUID courseId);

  List<RecentAttempt> recentAttempts(UUID studentId, UUID courseId, int limit);
}
