package io.github.samarthshubham.tutor.practice.api;

import java.util.List;
import java.util.UUID;

public interface PracticeQuery {

  List<String> openQuestionStems(UUID studentId, UUID courseId);
}
