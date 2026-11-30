package io.github.samarthshubham.tutor.mastery.service;

import io.github.samarthshubham.tutor.mastery.api.MasteryQuery;
import io.github.samarthshubham.tutor.practice.api.AdaptiveAvailability;
import io.github.samarthshubham.tutor.practice.api.AdaptivePlanner;
import java.util.List;
import java.util.UUID;
import java.util.random.RandomGenerator;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;

@Service
class AdaptivePlanningService implements AdaptivePlanner {
  private final MasteryQuery mastery;
  private final AdaptiveAvailability availability;
  private final AdaptiveSelector selector;

  AdaptivePlanningService(
      MasteryQuery mastery,
      AdaptiveAvailability availability,
      @Qualifier("adaptiveRandom") RandomGenerator random) {
    this.mastery = mastery;
    this.availability = availability;
    this.selector = new AdaptiveSelector(random);
  }

  @Override
  public List<PlannedSlot> plan(UUID studentId, UUID courseId, int questionCount) {
    return selector.select(
        mastery.masteryByTopic(studentId, courseId),
        availability.unattemptedByPublishedTopic(studentId, courseId),
        questionCount);
  }
}
