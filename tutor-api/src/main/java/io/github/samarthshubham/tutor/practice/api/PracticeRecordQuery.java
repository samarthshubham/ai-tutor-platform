package io.github.samarthshubham.tutor.practice.api;

import java.util.List;
import java.util.UUID;

public interface PracticeRecordQuery {

  List<UUID> sessionAttemptAndJobIdsOf(UUID courseId);
}
