package io.github.samarthshubham.tutor.practice.service;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import io.github.samarthshubham.tutor.ai.api.AiRateLimiter;
import io.github.samarthshubham.tutor.ai.api.QuestionType;
import io.github.samarthshubham.tutor.common.api.NotFoundException;
import io.github.samarthshubham.tutor.identity.api.*;
import io.github.samarthshubham.tutor.practice.api.AttemptGraded;
import io.github.samarthshubham.tutor.practice.domain.*;
import jakarta.persistence.EntityManager;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;

class SubmitServiceTest {
  @Test
  void missingOwnershipHidesTheAttemptBeforeWritingOrPublishing() {
    var attempts = mock(AttemptRepository.class);
    var sessions = mock(PracticeSessionRepository.class);
    var events = mock(ApplicationEventPublisher.class);
    var rateLimiter = mock(AiRateLimiter.class);
    var service =
        new SubmitService(
            sessions,
            attempts,
            mock(SessionService.class),
            mock(EntityManager.class),
            events,
            Clock.systemUTC(),
            new SessionViewMapper(mock(RelationshipQuery.class)),
            rateLimiter);
    var user = new CurrentUser(UUID.randomUUID(), "student", Role.STUDENT, UUID.randomUUID());
    assertThatThrownBy(() -> service.submit(user, UUID.randomUUID(), "an answer", null))
        .isInstanceOf(NotFoundException.class);
    verifyNoInteractions(sessions, events, rateLimiter);
  }

  @Test
  void submitsIncorrectChoiceAndPersistsOneAutomaticGrade() {
    var attempts = mock(AttemptRepository.class);
    var sessions = mock(PracticeSessionRepository.class);
    var entities = mock(EntityManager.class);
    var events = mock(ApplicationEventPublisher.class);
    var now = Instant.parse("2026-04-15T10:30:00Z");
    var user = new CurrentUser(UUID.randomUUID(), "student", Role.STUDENT, UUID.randomUUID());
    var session =
        new PracticeSession(
            user.id(), UUID.randomUUID(), PracticeMode.SELF, "Plant energy", null, null, now);
    var question = mock(Question.class);
    var topic = UUID.randomUUID();
    when(question.getType()).thenReturn(QuestionType.MCQ);
    when(question.getCorrectOption()).thenReturn(0);
    when(question.getTopicId()).thenReturn(topic);
    var attempt = new Attempt(session.getId(), UUID.randomUUID(), user.id(), now);
    when(attempts.sessionOfOwner(attempt.getId(), user.id()))
        .thenReturn(Optional.of(session.getId()));
    when(sessions.lockSession(session.getId())).thenReturn(Optional.of(session));
    when(sessions.entries(List.of(session.getId())))
        .thenReturn(List.of(new SessionEntry(session.getId(), 1, question, attempt)));
    var rateLimiter = mock(AiRateLimiter.class);
    var service =
        new SubmitService(
            sessions,
            attempts,
            mock(SessionService.class),
            entities,
            events,
            Clock.fixed(now, ZoneOffset.UTC),
            new SessionViewMapper(mock(RelationshipQuery.class)),
            rateLimiter);

    var submitted = service.submit(user, attempt.getId(), null, 1);

    verifyNoInteractions(rateLimiter);
    assertThat(submitted.status()).isEqualTo(AttemptStatus.GRADED);
    assertThat(submitted.selectedOption()).isEqualTo(1);
    assertThat(submitted.submittedAt()).isEqualTo(now);
    assertThat(submitted.grade().source()).isEqualTo(GradeSource.AUTO);
    assertThat(submitted.grade().score()).isEqualByComparingTo("0");
    assertThat(session.getStatus()).isEqualTo(SessionStatus.GRADED);
    assertThat(session.getAverageScore()).isEqualByComparingTo("0");
    verify(entities).persist(attempt.effectiveGrade());
    var published = ArgumentCaptor.forClass(AttemptGraded.class);
    verify(events).publishEvent(published.capture());
    assertThat(published.getValue().attemptId()).isEqualTo(attempt.getId());
    assertThat(published.getValue().topicId()).isEqualTo(topic);
    assertThat(published.getValue().score()).isEqualByComparingTo("0");
  }
}
