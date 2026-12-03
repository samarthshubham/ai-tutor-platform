package io.github.samarthshubham.tutor.practice.service;

import io.github.samarthshubham.tutor.ai.api.AiRateLimiter;
import io.github.samarthshubham.tutor.ai.api.GradingRequest;
import io.github.samarthshubham.tutor.ai.api.GradingResult;
import io.github.samarthshubham.tutor.ai.api.QuestionType;
import io.github.samarthshubham.tutor.common.api.ConflictException;
import io.github.samarthshubham.tutor.common.api.NotFoundException;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.practice.api.AttemptGraded;
import io.github.samarthshubham.tutor.practice.api.AttemptSubmitted;
import io.github.samarthshubham.tutor.practice.api.SessionGraded;
import io.github.samarthshubham.tutor.practice.domain.Attempt;
import io.github.samarthshubham.tutor.practice.domain.AttemptRepository;
import io.github.samarthshubham.tutor.practice.domain.AttemptStatus;
import io.github.samarthshubham.tutor.practice.domain.Grade;
import io.github.samarthshubham.tutor.practice.domain.PracticeSession;
import io.github.samarthshubham.tutor.practice.domain.PracticeSessionRepository;
import io.github.samarthshubham.tutor.practice.domain.SessionEntry;
import io.github.samarthshubham.tutor.practice.domain.SessionStatus;
import jakarta.persistence.EntityManager;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SubmitService {
  private final PracticeSessionRepository sessions;
  private final AttemptRepository attempts;
  private final SessionService visibility;
  private final EntityManager entities;
  private final ApplicationEventPublisher events;
  private final Clock clock;
  private final SessionViewMapper mapper;
  private final AiRateLimiter rateLimiter;

  public SubmitService(
      PracticeSessionRepository sessions,
      AttemptRepository attempts,
      SessionService visibility,
      EntityManager entities,
      ApplicationEventPublisher events,
      Clock clock,
      SessionViewMapper mapper,
      AiRateLimiter rateLimiter) {
    this.rateLimiter = rateLimiter;
    this.sessions = sessions;
    this.attempts = attempts;
    this.visibility = visibility;
    this.entities = entities;
    this.events = events;
    this.clock = clock;
    this.mapper = mapper;
  }

  @Transactional
  public SessionView.AttemptView submit(
      CurrentUser user, UUID attemptId, String text, Integer option) {
    UUID sessionId =
        attempts.sessionOfOwner(attemptId, user.id()).orElseThrow(SubmitService::attemptMissing);
    var session = lock(sessionId);
    var entries = lockedEntries(sessionId);
    var entry = entry(entries, attemptId);
    if (entry.attempt().getStatus() == AttemptStatus.DRAFT
        && entry.question().getType() != QuestionType.MCQ) {
      rateLimiter.check(user.id());
    }
    submit(entry, text, option);
    updateStatus(session, entries, clock.instant());
    return mapper.attempt(entry.attempt(), false);
  }

  @Transactional
  public SessionView submitSession(CurrentUser user, UUID sessionId) {
    var session = lock(sessionId);
    if (!session.getStudentId().equals(user.id())) throw new NotFoundException("Session not found");
    var entries = lockedEntries(sessionId);
    var drafts =
        entries.stream().filter(e -> e.attempt().getStatus() == AttemptStatus.DRAFT).toList();
    if (drafts.isEmpty()) throw new ConflictException("Session has already been submitted");
    if (drafts.stream().anyMatch(entry -> entry.question().getType() != QuestionType.MCQ)) {
      rateLimiter.check(user.id());
    }
    for (var entry : drafts)
      submit(entry, entry.attempt().getDraftText(), entry.attempt().getSelectedOption());
    updateStatus(session, entries, clock.instant());
    return visibility.get(user, sessionId);
  }

  private void submit(SessionEntry entry, String text, Integer option) {
    var attempt = entry.attempt();
    boolean multipleChoice = entry.question().getType() == QuestionType.MCQ;
    attempt.submit(
        multipleChoice ? null : Objects.requireNonNullElse(text, ""),
        multipleChoice ? option : null,
        clock.instant());
    if (multipleChoice) {
      record(
          entry,
          Grade.automatic(
              attempt, entry.question().getCorrectOption().equals(option), clock.instant()));
    } else {
      enqueue(attempt);
    }
  }

  @Transactional(readOnly = true)
  public SessionView.AttemptView get(CurrentUser user, UUID id) {
    var attempt = attempts.findById(id).orElseThrow(SubmitService::attemptMissing);
    visibility.requireVisible(user, attempt.getSessionId());
    return mapper.attempt(
        attempt, SessionViewMapper.Viewer.from(user.role()) == SessionViewMapper.Viewer.STAFF);
  }

  @Transactional(readOnly = true)
  public Optional<GradingRequest> work(AttemptSubmitted submitted) {
    return sessions.entries(List.of(submitted.sessionId())).stream()
        .filter(e ->
            e.attempt().getId().equals(submitted.attemptId())
                && e.attempt().getStatus() == AttemptStatus.GRADING)
        .map(e ->
            new GradingRequest(
                e.attempt().getStudentId(),
                e.question().getCourseId(),
                e.question().getLessonId(),
                e.question().getStem(),
                e.question().getReferenceAnswer(),
                e.question().getRubric(),
                e.attempt().getAnswerText()))
        .findFirst();
  }

  @Transactional
  public void complete(AttemptSubmitted submitted, GradingResult result) {
    var session = lock(submitted.sessionId());
    var entries = lockedEntries(session.getId());
    var entry = entry(entries, submitted.attemptId());
    if (entry.attempt().getStatus() != AttemptStatus.GRADING) return;
    record(entry, Grade.fromResult(entry.attempt(), result, clock.instant()));
    updateStatus(session, entries, clock.instant());
  }

  void updateStatus(PracticeSession session, List<SessionEntry> entries, Instant now) {
    var before = session.getStatus();
    session.updateStatus(entries, now);
    if (before != SessionStatus.GRADED && session.getStatus() == SessionStatus.GRADED) {
      events.publishEvent(
          new SessionGraded(
              session.getId(),
              session.getStudentId(),
              session.getCourseId(),
              session.getAverageScore()));
    }
  }

  void enqueue(Attempt attempt) {
    events.publishEvent(
        new AttemptSubmitted(attempt.getId(), attempt.getSessionId(), attempt.getStudentId()));
  }

  void record(SessionEntry entry, Grade grade) {
    var attempt = entry.attempt();
    attempt.recordGrade(grade);
    entities.persist(grade);
    events.publishEvent(
        new AttemptGraded(
            attempt.getId(),
            attempt.getSessionId(),
            attempt.getStudentId(),
            entry.question().getTopicId(),
            grade.getScore(),
            grade.getSource().name()));
  }

  @Transactional(propagation = Propagation.REQUIRES_NEW)
  public void fail(UUID id) {
    attempts.failGrading(id);
  }

  @Transactional
  public void failStale() {
    attempts.failStale(clock.instant().minus(Duration.ofMinutes(10)));
  }

  PracticeSession lock(UUID id) {
    return sessions.lockSession(id).orElseThrow(() -> new NotFoundException("Session not found"));
  }

  List<SessionEntry> lockedEntries(UUID session) {
    attempts.lockAttempts(session);
    return sessions.entries(List.of(session));
  }

  static SessionEntry entry(List<SessionEntry> entries, UUID id) {
    return entries.stream()
        .filter(e -> e.attempt().getId().equals(id))
        .findFirst()
        .orElseThrow(SubmitService::attemptMissing);
  }

  private static NotFoundException attemptMissing() {
    return new NotFoundException("Attempt not found");
  }
}
