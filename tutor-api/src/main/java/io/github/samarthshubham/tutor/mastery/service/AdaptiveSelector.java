package io.github.samarthshubham.tutor.mastery.service;

import io.github.samarthshubham.tutor.practice.api.AdaptivePlanner.PlannedSlot;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.random.RandomGenerator;

final class AdaptiveSelector {
  private final RandomGenerator random;

  AdaptiveSelector(RandomGenerator random) {
    this.random = random;
  }

  List<PlannedSlot> select(Map<UUID, Double> mastery, Map<UUID, Long> availability, int count) {
    var topics = new ArrayList<>(availability.keySet());
    if (topics.isEmpty()) return List.of();
    topics.sort(Comparator.naturalOrder());
    for (int index = topics.size() - 1; index > 0; index--) {
      java.util.Collections.swap(topics, index, random.nextInt(index + 1));
    }
    topics.sort(
        Comparator.comparingDouble((UUID topic) -> mastery.getOrDefault(topic, -1.0))
            .thenComparing(Comparator.comparingLong(availability::get).reversed()));
    int extraForWeakest = Math.max(0, count - topics.size());
    List<PlannedSlot> slots = new ArrayList<>(count);
    for (int index = 0; index < Math.min(count, topics.size()); index++) {
      UUID topic = topics.get(index);
      double score = mastery.getOrDefault(topic, 0.5);
      int topicCount = index == 0 ? 1 + extraForWeakest : 1;
      for (int question = 0; question < topicCount; question++) {
        slots.add(new PlannedSlot(topic, difficulty(score, question)));
      }
    }
    return List.copyOf(slots);
  }

  private static int difficulty(double mastery, int slot) {
    if (mastery < 0.40) return 1 + slot % 2;
    if (mastery < 0.75) return 3;
    return 4 + slot % 2;
  }
}
