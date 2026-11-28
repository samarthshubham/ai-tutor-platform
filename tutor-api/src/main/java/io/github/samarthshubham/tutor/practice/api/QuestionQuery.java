package io.github.samarthshubham.tutor.practice.api;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface QuestionQuery {
  List<QuestionRef> approvedFor(UUID topicId);

  Optional<QuestionDetail> find(UUID id);
}
