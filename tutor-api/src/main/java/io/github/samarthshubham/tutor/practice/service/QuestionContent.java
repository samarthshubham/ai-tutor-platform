package io.github.samarthshubham.tutor.practice.service;

import io.github.samarthshubham.tutor.ai.api.GeneratedQuestion;
import io.github.samarthshubham.tutor.ai.api.QuestionRules;
import io.github.samarthshubham.tutor.ai.api.QuestionType;
import io.github.samarthshubham.tutor.ai.api.RubricItem;
import io.github.samarthshubham.tutor.common.api.ValidationException;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.UUID;

public record QuestionContent(
    UUID courseId,
    UUID topicId,
    UUID lessonId,
    QuestionType type,
    @Min(1) @Max(5) int difficulty,
    String stem,
    List<String> options,
    Integer correctOption,
    String referenceAnswer,
    List<RubricItem> rubric) {

  GeneratedQuestion validated() {
    var content =
        new GeneratedQuestion(stem, type, options, correctOption, referenceAnswer, rubric, null);
    var fields = new LinkedHashMap<String, String>();
    for (var problem : QuestionRules.fieldProblems(content)) {
      fields.merge(problem.field(), problem.message(), (first, second) -> first + " " + second);
    }
    if (!fields.isEmpty()) {
      throw new ValidationException("Request is not valid", fields);
    }
    return content;
  }
}
