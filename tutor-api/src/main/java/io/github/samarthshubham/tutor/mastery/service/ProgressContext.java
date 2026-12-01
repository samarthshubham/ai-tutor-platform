package io.github.samarthshubham.tutor.mastery.service;

import io.github.samarthshubham.tutor.ai.api.RecentAttempt;
import io.github.samarthshubham.tutor.ai.api.StudentContextProvider;
import io.github.samarthshubham.tutor.ai.api.WeakTopic;
import io.github.samarthshubham.tutor.course.api.CourseQuery;
import io.github.samarthshubham.tutor.course.api.TopicRef;
import io.github.samarthshubham.tutor.mastery.domain.TopicMasteryRepository;
import io.github.samarthshubham.tutor.practice.api.GradeQuery;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
class ProgressContext implements StudentContextProvider {
  private final CourseQuery courses;
  private final TopicMasteryRepository mastery;
  private final GradeQuery grades;

  ProgressContext(CourseQuery courses, TopicMasteryRepository mastery, GradeQuery grades) {
    this.courses = courses;
    this.mastery = mastery;
    this.grades = grades;
  }

  @Override
  public List<WeakTopic> weakTopics(UUID studentId, UUID courseId) {
    return weakTopics(studentId, topicNames(courseId)).stream()
        .map(topic -> new WeakTopic(topic.topicName(), topic.mastery()))
        .toList();
  }

  @Override
  public List<RecentAttempt> recentAttempts(UUID studentId, UUID courseId, int limit) {
    return recentAttempts(studentId, courseId, limit, topicNames(courseId)).stream()
        .map(attempt ->
            new RecentAttempt(
                attempt.questionStem(),
                attempt.topicName(),
                attempt.score().doubleValue(),
                attempt.gradedAt()))
        .toList();
  }

  Map<UUID, String> topicNames(UUID courseId) {
    return courses.topicsOf(courseId).stream()
        .collect(Collectors.toMap(TopicRef::id, TopicRef::name));
  }

  List<StudentProgress.WeakTopic> weakTopics(UUID studentId, Map<UUID, String> topicNames) {
    if (topicNames.isEmpty()) return List.of();
    return mastery.weakTopics(studentId, topicNames.keySet(), Limit.of(3)).stream()
        .map(row ->
            new StudentProgress.WeakTopic(
                row.getTopicId(), topicNames.get(row.getTopicId()), row.getMastery().doubleValue()))
        .toList();
  }

  List<StudentProgress.RecentAttempt> recentAttempts(
      UUID studentId, UUID courseId, int limit, Map<UUID, String> topicNames) {
    return grades.recentAttempts(studentId, courseId, limit).stream()
        .map(row ->
            new StudentProgress.RecentAttempt(
                row.attemptId(),
                row.questionStem(),
                topicNames.get(row.topicId()),
                row.score(),
                row.gradedAt()))
        .toList();
  }
}
