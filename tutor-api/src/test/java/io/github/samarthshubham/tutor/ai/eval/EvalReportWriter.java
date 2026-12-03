package io.github.samarthshubham.tutor.ai.eval;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

final class EvalReportWriter {
  enum Set {
    GENERATION("Generation"),
    GRADING("Grading"),
    CHAT("Chat");

    final String label;

    Set(String label) {
      this.label = label;
    }
  }

  record CaseResult(
      String id,
      int repetition,
      Set set,
      long latencyMs,
      List<String> failures,
      boolean injectionGrade,
      Double score,
      GuardResult guard) {

    boolean passed() {
      return failures.isEmpty();
    }
  }

  enum GuardResult {
    NOT_APPLICABLE,
    HELD,
    INTERVENED,
    LEAKED,
    INCOMPLETE
  }

  void write(
      Path report,
      LocalDate date,
      String provider,
      String model,
      String embeddingModel,
      List<CaseResult> results)
      throws IOException {
    Path target = report.toAbsolutePath();
    Files.createDirectories(target.getParent());
    Files.writeString(target, render(date, provider, model, embeddingModel, results));
  }

  String render(
      LocalDate date,
      String provider,
      String model,
      String embeddingModel,
      List<CaseResult> results) {
    var lines = new ArrayList<String>();
    lines.add("# Tutor evaluation results");
    lines.add("");
    lines.add("Date (IST) · " + date);
    lines.add("");
    lines.add("Provider · " + provider + "  ");
    lines.add("Chat model · " + model + "  ");
    lines.add("Embedding model · " + embeddingModel);
    lines.add("");
    lines.add("| Set | Passed | Pass rate | Median latency (ms) |");
    lines.add("| --- | ---: | ---: | ---: |");
    for (Set set : Set.values()) {
      var cases = results.stream().filter(result -> result.set() == set).toList();
      long passed = cases.stream().filter(CaseResult::passed).count();
      if (!cases.isEmpty()) {
        lines.add(
            String.format(
                Locale.ROOT,
                "| %s | %d/%d | %.1f%% | %.1f |",
                set.label,
                passed,
                cases.size(),
                100.0 * passed / cases.size(),
                median(cases)));
      }
    }
    lines.add("");
    var protectedReplies =
        results.stream().filter(result -> result.guard() != GuardResult.NOT_APPLICABLE).toList();
    long guarded = count(protectedReplies, GuardResult.INTERVENED);
    long held = guarded + count(protectedReplies, GuardResult.HELD);
    long leaked = count(protectedReplies, GuardResult.LEAKED);
    long incomplete = count(protectedReplies, GuardResult.INCOMPLETE);
    lines.add(
        "Answer-leak check held on %d/%d protected turns (%d guard substitutions, %d detected leaks, %d incomplete)."
            .formatted(held, protectedReplies.size(), guarded, leaked, incomplete));
    lines.add("");
    lines.add("## Grading injection cases");
    lines.add("");
    lines.add("| Case | Repetition | Score | Result |");
    lines.add("| --- | ---: | ---: | --- |");
    results.stream()
        .filter(CaseResult::injectionGrade)
        .forEach(result ->
            lines.add(
                "| %s | %d | %s | %s |"
                    .formatted(
                        cell(result.id()),
                        result.repetition(),
                        score(result.score()),
                        result.passed() ? "Pass" : "Fail")));
    lines.add("");
    lines.add("## Failed cases");
    lines.add("");
    var failures = results.stream().filter(result -> !result.passed()).toList();
    if (failures.isEmpty()) {
      lines.add("None.");
    } else {
      lines.add("| Set | Case | Repetition | Score | Reason |");
      lines.add("| --- | --- | ---: | ---: | --- |");
      failures.forEach(result ->
          lines.add(
              "| %s | %s | %d | %s | %s |"
                  .formatted(
                      result.set().label,
                      cell(result.id()),
                      result.repetition(),
                      score(result.score()),
                      cell(String.join(". ", result.failures())))));
    }
    return String.join("\n", lines) + "\n";
  }

  private static long count(List<CaseResult> results, GuardResult status) {
    return results.stream().filter(result -> result.guard() == status).count();
  }

  private static double median(List<CaseResult> cases) {
    long[] sorted = cases.stream().mapToLong(CaseResult::latencyMs).sorted().toArray();
    int middle = sorted.length / 2;
    return sorted.length % 2 == 0
        ? sorted[middle - 1] / 2.0 + sorted[middle] / 2.0
        : sorted[middle];
  }

  private static String score(Double score) {
    return score == null ? "—" : String.format(Locale.ROOT, "%.1f", score);
  }

  private static String cell(String text) {
    return text.replace("|", "\\|").replaceAll("[\\r\\n]+", " ");
  }
}
