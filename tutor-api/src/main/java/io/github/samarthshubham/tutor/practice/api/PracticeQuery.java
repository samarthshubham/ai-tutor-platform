package io.github.samarthshubham.tutor.practice.api;

import java.util.List;
import java.util.UUID;

public interface PracticeQuery {

  List<TopicGrade> effectiveTopicGrades(UUID studentId, UUID topicId);

  List<OpenQuestion> openQuestions(UUID studentId, UUID courseId);

  default List<String> openQuestionStems(UUID studentId, UUID courseId) {
    return openQuestions(studentId, courseId).stream().map(OpenQuestion::stem).distinct().toList();
  }
}
