package io.github.samarthshubham.tutor.mastery.service;

import io.github.samarthshubham.tutor.practice.api.GradeQuery.DailyScore;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record StudentProgress(
    UUID studentId,
    UUID courseId,
    long sessionsCompleted,
    long attemptsGraded,
    BigDecimal averageScore,
    List<DailyScore> scoreByDay,
    List<WeakTopic> weakTopics,
    List<RecentAttempt> recentAttempts) {

  public record WeakTopic(UUID topicId, String topicName, double mastery) {}

  public record RecentAttempt(
      UUID attemptId, String questionStem, String topicName, BigDecimal score, Instant gradedAt) {}
}
