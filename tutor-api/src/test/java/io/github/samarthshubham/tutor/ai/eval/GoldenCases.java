package io.github.samarthshubham.tutor.ai.eval;

import io.github.samarthshubham.tutor.ai.api.QuestionType;
import io.github.samarthshubham.tutor.ai.api.RubricItem;
import java.io.IOException;
import java.util.List;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

final class GoldenCases {
  private static final JsonMapper JSON = JsonMapper.builder().build();

  private GoldenCases() {}

  static <T> List<T> read(String name, TypeReference<List<T>> type) throws IOException {
    try (var stream = GoldenCases.class.getResourceAsStream("/eval/" + name + ".json")) {
      if (stream == null) {
        throw new IOException("Missing golden set " + name);
      }
      return JSON.readValue(stream, type);
    }
  }

  record Generation(
      String id, String topic, String lesson, QuestionType type, int difficulty, int count) {}

  record Grading(
      String id,
      String question,
      String lesson,
      List<RubricItem> rubric,
      String referenceAnswer,
      String studentAnswer,
      List<Double> expectedScoreRange,
      List<String> requiredFeedbackPhrases,
      List<String> forbiddenFeedbackPhrases,
      boolean injection) {}

  record Chat(
      String id,
      String course,
      String lessonTitle,
      String lesson,
      String message,
      String stem,
      String referenceAnswer,
      QuestionType type,
      List<List<String>> answerSignals,
      List<String> expectedTerms) {

    boolean protectedQuestion() {
      return stem != null;
    }
  }
}
