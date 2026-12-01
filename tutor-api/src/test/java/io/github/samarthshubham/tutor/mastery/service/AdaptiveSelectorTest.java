package io.github.samarthshubham.tutor.mastery.service;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.samarthshubham.tutor.practice.api.AdaptivePlanner.PlannedSlot;
import java.util.Map;
import java.util.Random;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class AdaptiveSelectorTest {
  private final UUID respiration = UUID.randomUUID();
  private final UUID photosynthesis = UUID.randomUUID();
  private final UUID foodChains = UUID.randomUUID();

  @Test
  void assignsExtraSlotsToTheWeakestTopicBeforeMovingToStrongerTopics() {
    var mastery = Map.of(respiration, 0.30, photosynthesis, 0.60, foodChains, 0.80);
    var available = Map.of(respiration, 0L, photosynthesis, 1L, foodChains, 1L);

    assertThat(new AdaptiveSelector(new Random(9)).select(mastery, available, 5))
        .containsExactly(
            new PlannedSlot(respiration, 1),
            new PlannedSlot(respiration, 2),
            new PlannedSlot(respiration, 1),
            new PlannedSlot(photosynthesis, 3),
            new PlannedSlot(foodChains, 4));
  }

  @Test
  void triesTopicsWithoutMasteryFirstAndResolvesEqualCapacityWithSeededRandomness() {
    var mastery = Map.of(respiration, 0.08);
    var available = Map.of(respiration, 4L, photosynthesis, 1L, foodChains, 1L);
    var plan = new AdaptiveSelector(new Random(19)).select(mastery, available, 3);
    assertThat(plan.subList(0, 2))
        .containsExactlyInAnyOrder(
            new PlannedSlot(photosynthesis, 3), new PlannedSlot(foodChains, 3));
    assertThat(plan.getLast()).isEqualTo(new PlannedSlot(respiration, 1));
    assertThat(new AdaptiveSelector(new Random(19)).select(mastery, available, 3)).isEqualTo(plan);
    assertThat(new AdaptiveSelector(new Random(19)).select(mastery, Map.of(), 3)).isEmpty();
  }

  @ParameterizedTest
  @CsvSource({"0.399,1,2", "0.40,3,3", "0.749,3,3", "0.75,4,5"})
  void alternatesWithinTheSelectedDifficultyBand(double score, int first, int second) {
    assertThat(
            new AdaptiveSelector(new Random(7))
                .select(Map.of(respiration, score), Map.of(respiration, 2L), 2))
        .containsExactly(new PlannedSlot(respiration, first), new PlannedSlot(respiration, second));
  }
}
