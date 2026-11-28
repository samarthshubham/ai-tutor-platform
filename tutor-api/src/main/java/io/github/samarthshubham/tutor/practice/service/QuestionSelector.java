package io.github.samarthshubham.tutor.practice.service;

import io.github.samarthshubham.tutor.common.api.ConflictException;
import io.github.samarthshubham.tutor.practice.domain.QuestionRepository;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Component;

@Component
class QuestionSelector {

  private final QuestionRepository questions;

  QuestionSelector(QuestionRepository questions) {
    this.questions = questions;
  }

  List<UUID> select(UUID topicId, UUID studentId, int count) {
    var limit = PageRequest.ofSize(count);
    var selected = questions.unattempted(topicId, studentId, limit);
    if (selected.isEmpty()) {
      selected = questions.oldestAttempted(topicId, studentId, limit);
    }
    if (selected.isEmpty()) {
      throw new ConflictException("This topic has no approved questions");
    }
    return selected;
  }
}
