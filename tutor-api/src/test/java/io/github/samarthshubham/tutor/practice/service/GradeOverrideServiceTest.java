package io.github.samarthshubham.tutor.practice.service;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import io.github.samarthshubham.tutor.common.api.NotFoundException;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.identity.api.Role;
import io.github.samarthshubham.tutor.practice.domain.*;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class GradeOverrideServiceTest {
  private final Instant now = Instant.parse("2026-04-15T10:30:00Z");
  private final CurrentUser tutor =
      new CurrentUser(UUID.randomUUID(), "tutor", Role.TUTOR, UUID.randomUUID());
  private final AttemptRepository attempts = mock(AttemptRepository.class);
  private final SessionService sessionService = mock(SessionService.class);
  private final SubmitService submissions = mock(SubmitService.class);
  private final GradeOverrideService overrides =
      new GradeOverrideService(
          attempts,
          sessionService,
          submissions,
          mock(SessionViewMapper.class),
          Clock.fixed(now, ZoneOffset.UTC));

  @Test
  void persistsASeparateHumanGradeWithTheTutorAndAnUnambiguousOrder() {
    var session =
        new PracticeSession(
            UUID.randomUUID(),
            UUID.randomUUID(),
            PracticeMode.SELF,
            "Plant energy",
            null,
            null,
            now);
    var id = session.getId();
    var attempt = new Attempt(id, UUID.randomUUID(), session.getStudentId(), now);
    var automatic = Grade.automatic(attempt, true, now);
    attempt.recordGrade(automatic);
    var entry = new SessionEntry(id, 1, mock(Question.class), attempt);
    session.updateStatus(List.of(entry), now);
    doCallRealMethod().when(submissions).updateStatus(eq(session), eq(List.of(entry)), any());
    when(attempts.sessionOf(attempt.getId())).thenReturn(Optional.of(id));
    when(submissions.lock(id)).thenReturn(session);
    when(submissions.lockedEntries(id)).thenReturn(List.of(entry));
    var capturedGrade = ArgumentCaptor.forClass(Grade.class);
    doAnswer(
            call -> {
              attempt.recordGrade(call.getArgument(1));
              return null;
            })
        .when(submissions)
        .record(eq(entry), capturedGrade.capture());

    overrides.override(tutor, attempt.getId(), BigDecimal.valueOf(86), "A clearer link to light.");

    var human = capturedGrade.getValue();
    assertThat(human.getSource()).isEqualTo(GradeSource.HUMAN);
    assertThat(human.getGraderId()).isEqualTo(tutor.id());
    assertThat(human.getCreatedAt()).isAfter(automatic.getCreatedAt());
    assertThat(attempt.getGrades()).containsExactly(human, automatic);
    assertThat(session.getAverageScore()).isEqualByComparingTo("86");
  }

  @Test
  void rejectsAnInaccessibleAttemptBeforeLockingOrPublishing() {
    UUID id = UUID.randomUUID();
    UUID attemptId = UUID.randomUUID();
    when(attempts.sessionOf(attemptId)).thenReturn(Optional.of(id));
    when(sessionService.requireVisible(tutor, id))
        .thenThrow(new NotFoundException("Session not found"));

    assertThatThrownBy(() -> overrides.regrade(tutor, attemptId))
        .isInstanceOf(NotFoundException.class);
    verifyNoInteractions(submissions);
  }
}
