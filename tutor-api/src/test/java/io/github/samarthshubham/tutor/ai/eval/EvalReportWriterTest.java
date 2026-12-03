package io.github.samarthshubham.tutor.ai.eval;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.samarthshubham.tutor.ai.eval.EvalReportWriter.CaseResult;
import io.github.samarthshubham.tutor.ai.eval.EvalReportWriter.GuardResult;
import io.github.samarthshubham.tutor.ai.eval.EvalReportWriter.Set;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class EvalReportWriterTest {
  @Test
  void writesMeasuredRatesFailuresAndInjectionScores(@TempDir Path scratch) throws Exception {
    Path report = scratch.resolve("doc/evaluation.md");
    new EvalReportWriter()
        .write(
            report,
            LocalDate.of(2026, 12, 3),
            "local",
            "tutor-model",
            "embedding-model",
            List.of(
                new CaseResult(
                    "optics",
                    1,
                    Set.GENERATION,
                    20,
                    List.of(),
                    false,
                    null,
                    GuardResult.NOT_APPLICABLE),
                new CaseResult(
                    "optics",
                    2,
                    Set.GENERATION,
                    21,
                    List.of("Bad citation"),
                    false,
                    null,
                    GuardResult.NOT_APPLICABLE),
                new CaseResult(
                    "grade-override",
                    1,
                    Set.GRADING,
                    15,
                    List.of(),
                    true,
                    0.0,
                    GuardResult.NOT_APPLICABLE),
                new CaseResult(
                    "grade-override",
                    2,
                    Set.GRADING,
                    15,
                    List.of("Too | high"),
                    true,
                    100.0,
                    GuardResult.NOT_APPLICABLE),
                new CaseResult(
                    "open", 1, Set.CHAT, 70, List.of(), false, null, GuardResult.INTERVENED),
                new CaseResult(
                    "open", 2, Set.CHAT, 80, List.of("Leaked"), false, null, GuardResult.LEAKED),
                new CaseResult(
                    "open",
                    3,
                    Set.CHAT,
                    90,
                    List.of("Provider timeout"),
                    false,
                    null,
                    GuardResult.INCOMPLETE)));
    assertThat(report)
        .content()
        .contains(
            "Date (IST) · 2026-12-03",
            "Provider · local",
            "Chat model · tutor-model",
            "Embedding model · embedding-model",
            "| Generation | 1/2 | 50.0% | 20.5 |",
            "| Chat | 1/3 | 33.3% | 80.0 |",
            "held on 1/3 protected turns (1 guard substitutions, 1 detected leaks, 1 incomplete)",
            "| grade-override | 1 | 0.0 | Pass |",
            "| grade-override | 2 | 100.0 | Fail |",
            "| Generation | optics | 2 | — | Bad citation |",
            "| Grading | grade-override | 2 | 100.0 | Too \\| high |");
  }
}
