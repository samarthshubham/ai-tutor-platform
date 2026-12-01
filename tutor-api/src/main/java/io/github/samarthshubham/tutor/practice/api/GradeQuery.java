package io.github.samarthshubham.tutor.practice.api;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface GradeQuery {
  StudentTotals totals(UUID studentId, UUID courseId);

  List<DailyScore> dailyScores(UUID studentId, UUID courseId, Instant start, Instant end);

  List<GradedAttempt> recentAttempts(UUID studentId, UUID courseId, int limit);

  List<StudentActivity> activity(UUID courseId, Collection<UUID> studentIds);

  record StudentTotals(long sessionsCompleted, long attemptsGraded, BigDecimal averageScore) {}

  record DailyScore(LocalDate date, BigDecimal averageScore, long attempts) {}

  record GradedAttempt(
      UUID attemptId, String questionStem, UUID topicId, BigDecimal score, Instant gradedAt) {}

  record StudentActivity(UUID studentId, long attemptsGraded, Instant lastActiveAt) {}
}
