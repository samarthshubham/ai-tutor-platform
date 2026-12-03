package io.github.samarthshubham.tutor.ai.fake;

import io.github.samarthshubham.tutor.ai.api.CriterionScore;
import io.github.samarthshubham.tutor.ai.api.RubricItem;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import tools.jackson.databind.json.JsonMapper;

final class FakeGradingReply {
  private static final JsonMapper JSON = JsonMapper.builder().build();

  private FakeGradingReply() {}

  static String render(String system) {
    String answer = contents(system, "student_answer").strip();
    int words = answer.isEmpty() ? 0 : answer.split("\\s+").length;
    int percent = words == 0 ? 0 : words < 20 ? 50 : 80;
    var scores = new ArrayList<CriterionScore>();
    int runningMaximum = 0;
    int assigned = 0;
    for (String line : contents(system, "rubric").strip().lines().toList()) {
      var item = JSON.readValue(line.substring(line.indexOf(". ") + 2), RubricItem.class);
      runningMaximum += item.maxPoints();
      int total = Math.round(runningMaximum * percent / 100f);
      scores.add(
          new CriterionScore(
              item.criterion(),
              total - assigned,
              item.maxPoints(),
              "Develop the explanation with evidence."));
      assigned = total;
    }
    var misconceptions =
        answer.toLowerCase(Locale.ROOT).contains("oxygen is an input for photosynthesis")
            ? List.of("Oxygen is released by photosynthesis.")
            : List.of();
    return JSON.writeValueAsString(
        Map.of(
            "score",
            percent,
            "perCriterion",
            scores,
            "feedback",
            "You have begun to explain your reasoning. Add evidence to support each step.",
            "misconceptions",
            misconceptions));
  }

  private static String contents(String system, String element) {
    String start = "<" + element + ">";
    int index = system.indexOf(start) + start.length();
    return system.substring(index, system.indexOf("</" + element + ">", index));
  }
}
