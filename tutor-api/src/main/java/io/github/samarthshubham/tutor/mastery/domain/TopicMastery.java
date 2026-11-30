package io.github.samarthshubham.tutor.mastery.domain;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@IdClass(TopicMasteryId.class)
public class TopicMastery {
  @Id private UUID studentId;
  @Id private UUID topicId;
  private BigDecimal mastery;
  private int attempts;
  private UUID lastAttemptId;
  private Instant createdAt;
  private Instant updatedAt;

  protected TopicMastery() {}

  public TopicMastery(TopicMasteryId id, Instant createdAt) {
    studentId = id.studentId();
    topicId = id.topicId();
    this.createdAt = createdAt;
  }

  public void record(BigDecimal mastery, int attempts, UUID lastAttemptId, Instant updatedAt) {
    this.mastery = mastery;
    this.attempts = attempts;
    this.lastAttemptId = lastAttemptId;
    this.updatedAt = updatedAt;
  }

  public UUID getTopicId() {
    return topicId;
  }

  public double getMastery() {
    return mastery.doubleValue();
  }

  public int getAttempts() {
    return attempts;
  }

  public Instant getUpdatedAt() {
    return updatedAt;
  }
}
