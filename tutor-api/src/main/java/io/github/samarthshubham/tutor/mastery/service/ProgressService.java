package io.github.samarthshubham.tutor.mastery.service;

import io.github.samarthshubham.tutor.common.api.NotFoundException;
import io.github.samarthshubham.tutor.course.api.CourseAccess;
import io.github.samarthshubham.tutor.course.api.CourseQuery;
import io.github.samarthshubham.tutor.course.api.TopicRef;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.identity.api.RelationshipQuery;
import io.github.samarthshubham.tutor.identity.api.UserSummary;
import io.github.samarthshubham.tutor.mastery.domain.TopicMasteryRepository;
import io.github.samarthshubham.tutor.practice.api.GradeQuery;
import io.github.samarthshubham.tutor.practice.api.GradeQuery.StudentActivity;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class ProgressService {
  private final CourseAccess access;
  private final CourseQuery courses;
  private final RelationshipQuery relationships;
  private final TopicMasteryRepository mastery;
  private final GradeQuery grades;
  private final ProgressContext context;
  private final Clock clock;

  ProgressService(
      CourseAccess access,
      CourseQuery courses,
      RelationshipQuery relationships,
      TopicMasteryRepository mastery,
      GradeQuery grades,
      ProgressContext context,
      Clock clock) {
    this.access = access;
    this.courses = courses;
    this.relationships = relationships;
    this.mastery = mastery;
    this.grades = grades;
    this.context = context;
    this.clock = clock;
  }

  public StudentProgress student(CurrentUser user, UUID studentId, UUID courseId) {
    access.requireCourseAccess(user, courseId);
    access.requireStudentAccess(user, studentId);
    if (!courses.isEnrolled(courseId, studentId)) throw new NotFoundException("Student not found");

    var today = LocalDate.ofInstant(clock.instant(), ZoneOffset.UTC);
    var start = today.minusDays(13).atStartOfDay().toInstant(ZoneOffset.UTC);
    var end = today.plusDays(1).atStartOfDay().toInstant(ZoneOffset.UTC);
    var totals = grades.totals(studentId, courseId);
    var topicNames = context.topicNames(courseId);
    return new StudentProgress(
        studentId,
        courseId,
        totals.sessionsCompleted(),
        totals.attemptsGraded(),
        totals.averageScore(),
        grades.dailyScores(studentId, courseId, start, end),
        context.weakTopics(studentId, topicNames),
        context.recentAttempts(studentId, courseId, 5, topicNames));
  }

  public CourseProgress course(CurrentUser user, UUID courseId) {
    access.requireCourseManagement(user, courseId);
    var topics = courses.topicsOf(courseId);
    var studentIds = courses.studentIdsOf(courseId);
    var topicIds = topics.stream().map(TopicRef::id).toList();
    var queryMastery = !topicIds.isEmpty() && !studentIds.isEmpty();
    var topicAverages =
        queryMastery
            ? mastery.topicAverages(topicIds, studentIds).stream()
                .collect(
                    Collectors.toMap(
                        TopicMasteryRepository.TopicAverage::getTopicId, Function.identity()))
            : Map.<UUID, TopicMasteryRepository.TopicAverage>of();
    var studentAverages =
        queryMastery
            ? mastery.studentAverages(topicIds, studentIds).stream()
                .collect(
                    Collectors.toMap(
                        TopicMasteryRepository.StudentAverage::getStudentId,
                        TopicMasteryRepository.StudentAverage::getAverageMastery))
            : Map.<UUID, Double>of();
    var activity =
        grades.activity(courseId, studentIds).stream()
            .collect(Collectors.toMap(StudentActivity::studentId, Function.identity()));
    var topicSummaries =
        topics.stream().map(topic -> topicSummary(topic, topicAverages.get(topic.id()))).toList();
    var studentSummaries =
        relationships.findUsers(studentIds).stream()
            .map(student ->
                studentSummary(
                    student,
                    studentAverages.getOrDefault(student.id(), 0.0),
                    activity.get(student.id())))
            .toList();
    return new CourseProgress(courseId, studentIds.size(), topicSummaries, studentSummaries);
  }

  private static CourseProgress.Topic topicSummary(
      TopicRef topic, TopicMasteryRepository.TopicAverage row) {
    return new CourseProgress.Topic(
        topic.id(),
        topic.name(),
        row == null ? 0 : row.getAverageMastery(),
        row == null ? 0 : row.getStudentsBelowDeveloping());
  }

  private static CourseProgress.StudentSummary studentSummary(
      UserSummary student, double average, StudentActivity activity) {
    return new CourseProgress.StudentSummary(
        student.id(),
        student.displayName(),
        average,
        activity == null ? 0 : activity.attemptsGraded(),
        activity == null ? null : activity.lastActiveAt());
  }
}
