package io.github.samarthshubham.tutor.ai.api;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

public final class QuestionRules {

  private QuestionRules() {}

  public record Problem(String field, String message) {}

  public static List<String> problems(GeneratedQuestion question) {
    return fieldProblems(question).stream().map(Problem::message).toList();
  }

  public static List<Problem> fieldProblems(GeneratedQuestion question) {
    if (question == null) {
      return List.of(new Problem("question", "Provide a question object."));
    }
    List<Problem> problems = new ArrayList<>();
    String stem = question.stem();
    if (stem == null || stem.isBlank() || stem.length() < 10 || stem.length() > 2000) {
      problems.add(new Problem("stem", "Provide a stem of 10 to 2000 characters."));
    }
    if (question.type() == null) {
      problems.add(new Problem("type", "Set the type to MCQ, SHORT, or WRITING."));
    } else if (question.type() == QuestionType.MCQ) {
      checkChoices(question, problems);
    } else {
      checkWrittenAnswer(question, problems);
    }
    return List.copyOf(problems);
  }

  private static void checkChoices(GeneratedQuestion question, List<Problem> problems) {
    List<String> options = question.options();
    if (options == null
        || options.size() != 4
        || options.stream().anyMatch(option -> option == null || option.isBlank())
        || options.stream().map(String::strip).distinct().count() != 4) {
      problems.add(new Problem("options", "Provide exactly four distinct non-blank options."));
    }
    Integer answer = question.correctOption();
    if (answer == null || answer < 0 || answer > 3) {
      problems.add(new Problem("correctOption", "Set correctOption to an integer from 0 to 3."));
    }
  }

  private static void checkWrittenAnswer(GeneratedQuestion question, List<Problem> problems) {
    if (question.options() != null || question.correctOption() != null) {
      problems.add(new Problem("options", "Set options and correctOption to null."));
    }
    if (question.referenceAnswer() == null || question.referenceAnswer().isBlank()) {
      problems.add(new Problem("referenceAnswer", "Provide a non-blank reference answer."));
    }
    List<RubricItem> rubric = question.rubric();
    if (rubric == null || rubric.isEmpty() || rubric.size() > 6) {
      problems.add(new Problem("rubric", "Provide one to six rubric items."));
      return;
    }
    if (rubric.stream()
        .anyMatch(item -> item == null || item.criterion() == null || item.criterion().isBlank())) {
      problems.add(new Problem("rubric", "Provide a non-blank criterion for each rubric item."));
    }
    if (rubric.stream()
        .filter(Objects::nonNull)
        .anyMatch(item -> item.maxPoints() < 1 || item.maxPoints() > 10)) {
      problems.add(
          new Problem("rubric", "Set each rubric item's maxPoints to an integer from 1 to 10."));
    }
  }
}
