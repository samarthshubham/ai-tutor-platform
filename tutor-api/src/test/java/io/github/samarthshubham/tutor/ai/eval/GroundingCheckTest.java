package io.github.samarthshubham.tutor.ai.eval;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

class GroundingCheckTest {
  @Test
  void matchesKeywordsCaseInsensitivelyInACitedChunk() {
    assertThat(
            GroundingCheck.supported(
                "How does cooling cause condensation in the atmosphere?",
                List.of("River water evaporates.", "COOLING of vapour causes condensation.")))
        .isTrue();
  }

  @Test
  void commonQuestionWordsAndMissingSourcesCannotProvideSupport() {
    assertThat(
            GroundingCheck.supported(
                "What does chlorophyll absorb?", List.of("What does a pond contain?")))
        .isFalse();
    assertThat(GroundingCheck.supported("What does chlorophyll absorb?", List.of())).isFalse();
    assertThat(GroundingCheck.supported("What does it do?", List.of("What does it do?"))).isFalse();
  }

  @Test
  void keywordsMustMeetTheThresholdInTheSameChunk() {
    String stem = "Compare evaporation condensation precipitation runoff freezing.";
    assertThat(GroundingCheck.supported(stem, List.of("Evaporation.", "Condensation."))).isFalse();
    assertThat(GroundingCheck.supported(stem, List.of("Evaporation and condensation."))).isTrue();
  }
}
