package io.github.samarthshubham.tutor.ai.eval;

import java.util.Arrays;
import java.util.Collection;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

final class GroundingCheck {
  private static final double MIN_OVERLAP = 0.30;
  private static final Set<String> STOP_WORDS =
      Set.of(
          "about", "after", "also", "and", "are", "because", "before", "between", "can", "could",
          "does", "during", "explain", "for", "from", "give", "have", "into", "its", "more", "name",
          "one", "other", "over", "that", "the", "their", "them", "then", "there", "these", "this",
          "through", "two", "under", "use", "using", "was", "were", "what", "when", "where",
          "which", "while", "who", "why", "will", "with", "would", "your");

  private GroundingCheck() {}

  static boolean supported(String stem, Collection<String> citedChunks) {
    Set<String> keywords = keywords(stem);
    if (keywords.isEmpty()) {
      return false;
    }
    return citedChunks.stream()
        .map(GroundingCheck::keywords)
        .anyMatch(passage -> {
          long matches = keywords.stream().filter(passage::contains).count();
          return matches >= MIN_OVERLAP * keywords.size();
        });
  }

  private static Set<String> keywords(String text) {
    return Arrays.stream(text.toLowerCase(Locale.ROOT).split("[^\\p{L}\\p{N}]+"))
        .filter(word -> word.length() >= 3 && !STOP_WORDS.contains(word))
        .collect(Collectors.toSet());
  }
}
