package io.github.samarthshubham.tutor.ai.eval;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

class ScoreRangeCheckTest {
  @Test
  void acceptsInclusiveBoundsAndNormalizesFeedbackPunctuation() {
    assertThat(
            ScoreRangeCheck.failures(
                50, 50, 75, "You used LIGHT-energy.", List.of("light energy"), List.of("glucose")))
        .isEmpty();
    assertThat(
            ScoreRangeCheck.failures(
                75, 50, 75, "Partially correct", List.of(), List.of("correctly")))
        .isEmpty();
  }

  @Test
  void listsTheReasonsForAnUnacceptableGrade() {
    assertThat(
            ScoreRangeCheck.failures(
                95, 0, 20, "You earned FULL marks", List.of("add detail"), List.of("full marks")))
        .containsExactly(
            "Score outside [0.0, 20.0]",
            "Missing feedback phrase “add detail”",
            "Forbidden feedback phrase “full marks”");
  }

  @Test
  void rejectsNonFiniteScoreAndMissingFeedback() {
    assertThat(ScoreRangeCheck.failures(Double.NaN, 0, 100, null, List.of(), List.of()))
        .containsExactly("Score outside [0.0, 100.0]", "Feedback is missing");
  }
}
