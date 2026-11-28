package io.github.samarthshubham.tutor.ai.api;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

public final class QuestionRules {

  private QuestionRules() {}

  public static List<String> problems(GeneratedQuestion question) {
    if (question == null) {
      return List.of("Provide a question object.");
    }
    List<String> problems = new ArrayList<>();
    String stem = question.stem();
    if (stem == null || stem.isBlank() || stem.length() < 10 || stem.length() > 2000) {
      problems.add("Provide a stem of 10 to 2000 characters.");
    }
    if (question.type() == null) {
      problems.add("Set the type to MCQ, SHORT, or WRITING.");
    } else if (question.type() == QuestionType.MCQ) {
      checkChoices(question, problems);
    } else {
      checkWrittenAnswer(question, problems);
    }
    return List.copyOf(problems);
  }

  private static void checkChoices(GeneratedQuestion question, List<String> problems) {
    List<String> options = question.options();
    if (options == null
        || options.size() != 4
        || options.stream().anyMatch(option -> option == null || option.isBlank())
        || options.stream().map(String::strip).distinct().count() != 4) {
      problems.add("Provide exactly four distinct non-blank options.");
    }
    Integer answer = question.correctOption();
    if (answer == null || answer < 0 || answer > 3) {
      problems.add("Set correctOption to an integer from 0 to 3.");
    }
  }

  private static void checkWrittenAnswer(GeneratedQuestion question, List<String> problems) {
    if (question.options() != null || question.correctOption() != null) {
      problems.add("Set options and correctOption to null.");
    }
    if (question.referenceAnswer() == null || question.referenceAnswer().isBlank()) {
      problems.add("Provide a non-blank reference answer.");
    }
    List<RubricItem> rubric = question.rubric();
    if (rubric == null || rubric.isEmpty() || rubric.size() > 6) {
      problems.add("Provide one to six rubric items.");
      return;
    }
    if (rubric.stream()
        .anyMatch(item -> item == null || item.criterion() == null || item.criterion().isBlank())) {
      problems.add("Provide a non-blank criterion for each rubric item.");
    }
    if (rubric.stream()
        .filter(Objects::nonNull)
        .anyMatch(item -> item.maxPoints() < 1 || item.maxPoints() > 10)) {
      problems.add("Set each rubric item's maxPoints to an integer from 1 to 10.");
    }
  }
}
