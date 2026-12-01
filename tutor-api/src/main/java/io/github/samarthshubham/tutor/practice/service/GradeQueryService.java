package io.github.samarthshubham.tutor.practice.service;

import io.github.samarthshubham.tutor.practice.api.GradeQuery;
import io.github.samarthshubham.tutor.practice.domain.GradeProjectionRepository;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
class GradeQueryService implements GradeQuery {
  private final GradeProjectionRepository grades;

  GradeQueryService(GradeProjectionRepository grades) {
    this.grades = grades;
  }

  @Override
  public StudentTotals totals(UUID studentId, UUID courseId) {
    var row = grades.totals(studentId, courseId);
    return new StudentTotals(
        row.getSessionsCompleted(), row.getAttemptsGraded(), row.getAverageScore());
  }

  @Override
  public List<DailyScore> dailyScores(UUID studentId, UUID courseId, Instant start, Instant end) {
    return grades.dailyScores(studentId, courseId, start, end).stream()
        .map(row -> new DailyScore(row.getDate(), row.getAverageScore(), row.getAttempts()))
        .toList();
  }

  @Override
  public List<GradedAttempt> recentAttempts(UUID studentId, UUID courseId, int limit) {
    if (limit <= 0) return List.of();
    return grades.recentAttempts(studentId, courseId, limit).stream()
        .map(row ->
            new GradedAttempt(
                row.getAttemptId(),
                row.getQuestionStem(),
                row.getTopicId(),
                row.getScore(),
                row.getGradedAt()))
        .toList();
  }

  @Override
  public List<StudentActivity> activity(UUID courseId, Collection<UUID> studentIds) {
    if (studentIds.isEmpty()) return List.of();
    return grades.activity(courseId, studentIds).stream()
        .map(row ->
            new StudentActivity(row.getStudentId(), row.getAttemptsGraded(), row.getLastActiveAt()))
        .toList();
  }
}
