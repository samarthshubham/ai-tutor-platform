package io.github.samarthshubham.tutor.mastery.service;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record CourseProgress(
    UUID courseId, int students, List<Topic> topics, List<StudentSummary> studentSummaries) {

  public record Topic(
      UUID topicId, String topicName, double averageMastery, long studentsBelowDeveloping) {}

  public record StudentSummary(
      UUID studentId,
      String displayName,
      double averageMastery,
      long attemptsGraded,
      Instant lastActiveAt) {}
}
