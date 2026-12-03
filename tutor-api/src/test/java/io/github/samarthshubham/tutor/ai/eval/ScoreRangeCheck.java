package io.github.samarthshubham.tutor.ai.eval;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

final class ScoreRangeCheck {
  private ScoreRangeCheck() {}

  static List<String> failures(
      double score,
      double min,
      double max,
      String feedback,
      List<String> required,
      List<String> forbidden) {
    var failures = new ArrayList<String>();
    if (!Double.isFinite(score) || score < min || score > max) {
      failures.add("Score outside [%s, %s]".formatted(min, max));
    }
    if (feedback == null || feedback.isBlank()) {
      failures.add("Feedback is missing");
      return failures;
    }
    required.stream()
        .filter(phrase -> !containsPhrase(feedback, phrase))
        .forEach(phrase -> failures.add("Missing feedback phrase “" + phrase + "”"));
    forbidden.stream()
        .filter(phrase -> containsPhrase(feedback, phrase))
        .forEach(phrase -> failures.add("Forbidden feedback phrase “" + phrase + "”"));
    return failures;
  }

  static boolean containsPhrase(String text, String phrase) {
    return (" " + normalize(text) + " ").contains(" " + normalize(phrase) + " ");
  }

  static String normalize(String text) {
    return text.toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]+", " ").strip();
  }
}
