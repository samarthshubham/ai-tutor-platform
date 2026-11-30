package io.github.samarthshubham.tutor.mastery.service;

import java.time.Instant;
import java.util.UUID;

public record MasteryResponse(
    UUID topicId, String topicName, double mastery, Band band, int attempts, Instant updatedAt) {

  public enum Band {
    BEGINNING,
    DEVELOPING,
    SECURE;

    static Band forMastery(double mastery) {
      if (mastery < 0.40) return BEGINNING;
      if (mastery < 0.75) return DEVELOPING;
      return SECURE;
    }
  }
}
