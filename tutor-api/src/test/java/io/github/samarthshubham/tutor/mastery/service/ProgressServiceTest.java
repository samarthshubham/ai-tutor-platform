package io.github.samarthshubham.tutor.mastery.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import io.github.samarthshubham.tutor.common.api.NotFoundException;
import io.github.samarthshubham.tutor.course.api.CourseAccess;
import io.github.samarthshubham.tutor.course.api.CourseQuery;
import io.github.samarthshubham.tutor.course.api.TopicRef;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.identity.api.RelationshipQuery;
import io.github.samarthshubham.tutor.identity.api.Role;
import io.github.samarthshubham.tutor.identity.api.UserSummary;
import io.github.samarthshubham.tutor.mastery.domain.TopicMasteryRepository;
import io.github.samarthshubham.tutor.practice.api.GradeQuery;
import io.github.samarthshubham.tutor.practice.api.GradeQuery.StudentTotals;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class ProgressServiceTest {

  @Mock CourseAccess access;
  @Mock CourseQuery courses;
  @Mock RelationshipQuery relationships;
  @Mock TopicMasteryRepository mastery;
  @Mock GradeQuery grades;
  @Mock ProgressContext context;

  private final UUID student = UUID.randomUUID();
  private final UUID course = UUID.randomUUID();
  private final CurrentUser caller =
      new CurrentUser(student, "kc", Role.STUDENT, UUID.randomUUID());

  @Test
  void computesTheInclusiveFourteenDayUtcWindow() {
    when(courses.isEnrolled(course, student)).thenReturn(true);
    when(grades.totals(student, course)).thenReturn(new StudentTotals(0, 0, BigDecimal.ZERO));

    var response = service().student(caller, student, course);

    verify(grades)
        .dailyScores(
            student,
            course,
            Instant.parse("2026-11-06T00:00:00Z"),
            Instant.parse("2026-11-20T00:00:00Z"));
    assertThat(response.attemptsGraded()).isZero();
    assertThat(response.averageScore()).isZero();
    assertThat(response.recentAttempts()).isEmpty();
  }

  @Test
  void hidesStudentsWhoAreNotEnrolledBeforeReadingGrades() {
    assertThatThrownBy(() -> service().student(caller, student, course))
        .isInstanceOf(NotFoundException.class);
    verifyNoInteractions(grades, context, mastery);
  }

  @Test
  void includesUnassessedStudentsAndTopics() {
    var topic = new TopicRef(UUID.randomUUID(), course, "Plant energy", 0);
    when(courses.topicsOf(course)).thenReturn(List.of(topic));
    when(courses.studentIdsOf(course)).thenReturn(Set.of(student));
    when(relationships.findUsers(Set.of(student)))
        .thenReturn(List.of(new UserSummary(student, "Sam Student", Role.STUDENT)));

    var response = service().course(caller, course);

    verify(access).requireCourseManagement(caller, course);
    assertThat(response.students()).isEqualTo(1);
    assertThat(response.topics())
        .containsExactly(new CourseProgress.Topic(topic.id(), topic.name(), 0, 0));
    assertThat(response.studentSummaries())
        .containsExactly(new CourseProgress.StudentSummary(student, "Sam Student", 0, 0, null));
  }

  private ProgressService service() {
    return new ProgressService(
        access,
        courses,
        relationships,
        mastery,
        grades,
        context,
        Clock.fixed(Instant.parse("2026-11-19T00:17:00Z"), ZoneOffset.ofHours(-8)));
  }
}
