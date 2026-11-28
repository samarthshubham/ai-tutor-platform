package io.github.samarthshubham.tutor.ai.fake;

import io.github.samarthshubham.tutor.ai.api.GeneratedQuestion;
import io.github.samarthshubham.tutor.ai.api.QuestionType;
import io.github.samarthshubham.tutor.ai.api.RubricItem;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;
import tools.jackson.databind.json.JsonMapper;

final class FakeQuestionReply {

  private static final JsonMapper JSON = JsonMapper.builder().build();

  private FakeQuestionReply() {}

  static String render(String prompt) {
    QuestionType type = QuestionType.valueOf(field(prompt, "Type: "));
    int count = Integer.parseInt(field(prompt, "Count: "));
    UUID source = UUID.fromString(field(prompt, "Chunk ID: "));
    var questions =
        IntStream.rangeClosed(1, count).mapToObj(number -> question(type, number, source)).toList();
    return JSON.writeValueAsString(Map.of("questions", questions));
  }

  private static GeneratedQuestion question(QuestionType type, int number, UUID source) {
    if (type == QuestionType.MCQ) {
      return new GeneratedQuestion(
          "Question " + number + ": Which choice uses evidence from the lesson?",
          type,
          List.of("A supported explanation", "An unrelated detail", "An opinion", "A guess"),
          0,
          null,
          null,
          List.of(source));
    }
    String task =
        type == QuestionType.SHORT
            ? "State one lesson fact."
            : "Explain a lesson idea using evidence.";
    return new GeneratedQuestion(
        "Question " + number + ": " + task,
        type,
        null,
        null,
        "Identify a relevant fact and connect it to the lesson.",
        List.of(new RubricItem("Cites a relevant lesson fact", 2)),
        List.of(source));
  }

  private static String field(String prompt, String prefix) {
    return prompt
        .lines()
        .filter(line -> line.startsWith(prefix))
        .findFirst()
        .map(line -> line.substring(prefix.length()))
        .orElseThrow(
            () -> new IllegalStateException("Question prompt is missing " + prefix.trim()));
  }
}
