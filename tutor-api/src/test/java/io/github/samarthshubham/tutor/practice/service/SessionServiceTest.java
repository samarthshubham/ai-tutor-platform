package io.github.samarthshubham.tutor.practice.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import io.github.samarthshubham.tutor.common.api.ConflictException;
import io.github.samarthshubham.tutor.common.api.NotFoundException;
import io.github.samarthshubham.tutor.common.api.ValidationException;
import io.github.samarthshubham.tutor.course.api.CourseAccess;
import io.github.samarthshubham.tutor.course.api.CourseQuery;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.identity.api.RelationshipQuery;
import io.github.samarthshubham.tutor.identity.api.Role;
import io.github.samarthshubham.tutor.practice.domain.AttemptRepository;
import io.github.samarthshubham.tutor.practice.domain.PracticeMode;
import io.github.samarthshubham.tutor.practice.domain.PracticeSessionRepository;
import io.github.samarthshubham.tutor.practice.domain.QuestionRepository;
import jakarta.persistence.EntityManager;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;

class SessionServiceTest {

  private final AttemptRepository attempts = mock(AttemptRepository.class);
  private final CourseAccess access = mock(CourseAccess.class);
  private final CourseQuery courses = mock(CourseQuery.class);
  private final QuestionRepository questions = mock(QuestionRepository.class);
  private final EntityManager entities = mock(EntityManager.class);
  private final ApplicationEventPublisher events = mock(ApplicationEventPublisher.class);
  private final Instant now = Instant.parse("2026-10-01T12:30:00Z");
  private final SessionService service =
      new SessionService(
          mock(PracticeSessionRepository.class),
          attempts,
          questions,
          mock(QuestionSelector.class),
          access,
          courses,
          mock(RelationshipQuery.class),
          new SessionViewMapper(
              org.mockito.Mockito.mock(
                  io.github.samarthshubham.tutor.identity.api.RelationshipQuery.class)),
          entities,
          events,
          Clock.fixed(now, ZoneOffset.UTC));
  private final UUID attempt = UUID.randomUUID();
  private final CurrentUser student =
      new CurrentUser(UUID.randomUUID(), "student", Role.STUDENT, UUID.randomUUID());

  @Test
  void aSuccessfulDraftUpdateReturnsItsTimestampWithoutAnOwnershipLookup() {
    when(attempts.saveDraft(attempt, student.id(), "", 2, now)).thenReturn(1);

    assertThat(service.saveDraft(student, attempt, "", 2)).isEqualTo(now);
    verify(attempts, never()).existsByIdAndStudentId(attempt, student.id());
  }

  @Test
  void aFailedUpdateDistinguishesAnOwnedNonDraftFromAnInvisibleAttempt() {
    assertThatThrownBy(() -> service.saveDraft(student, attempt, "Work", null))
        .isInstanceOf(NotFoundException.class);
    when(attempts.existsByIdAndStudentId(attempt, student.id())).thenReturn(true);
    assertThatThrownBy(() -> service.saveDraft(student, attempt, "Work", null))
        .isInstanceOf(ConflictException.class);
  }

  @Test
  void adaptiveModeIsRejectedBeforeReadingTheCourse() {
    assertThatThrownBy(() ->
            service.start(student, UUID.randomUUID(), PracticeMode.ADAPTIVE, UUID.randomUUID(), 1))
        .isInstanceOf(ValidationException.class);
    verifyNoInteractions(access);
  }

  @Test
  void duplicateAssignmentsAreRejectedBeforeWritingOrPublishing() {
    UUID course = UUID.randomUUID();
    UUID question = UUID.randomUUID();
    var tutor = new CurrentUser(UUID.randomUUID(), "tutor", Role.TUTOR, student.schoolId());
    when(courses.isEnrolled(course, student.id())).thenReturn(true);

    assertThatThrownBy(() ->
            service.assign(
                tutor, student.id(), course, "Recent work", List.of(question, question), null))
        .isInstanceOf(ValidationException.class);
    verifyNoInteractions(questions, entities, events);
  }
}
