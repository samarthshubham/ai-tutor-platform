package io.github.samarthshubham.tutor.practice.service;

import io.github.samarthshubham.tutor.common.api.ConflictException;
import io.github.samarthshubham.tutor.common.api.NotFoundException;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.practice.domain.AttemptRepository;
import io.github.samarthshubham.tutor.practice.domain.AttemptStatus;
import io.github.samarthshubham.tutor.practice.domain.Grade;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class GradeOverrideService {
  private final AttemptRepository attempts;
  private final SessionService sessions;
  private final SubmitService submissions;
  private final SessionViewMapper mapper;
  private final Clock clock;

  GradeOverrideService(
      AttemptRepository attempts,
      SessionService sessions,
      SubmitService submissions,
      SessionViewMapper mapper,
      Clock clock) {
    this.attempts = attempts;
    this.sessions = sessions;
    this.submissions = submissions;
    this.mapper = mapper;
    this.clock = clock;
  }

  @Transactional
  public SessionView.GradeView override(
      CurrentUser user, UUID id, BigDecimal score, String feedback) {
    UUID sessionId = visibleSession(user, id);
    var session = submissions.lock(sessionId);
    var entries = submissions.lockedEntries(sessionId);
    var entry = SubmitService.entry(entries, id);
    var attempt = entry.attempt();
    if (attempt.getStatus() != AttemptStatus.GRADED)
      throw new ConflictException("Only a graded attempt can be overridden");

    var now = clock.instant().truncatedTo(ChronoUnit.MICROS);
    var latest = attempt.getGrades().getFirst().getCreatedAt();
    if (!now.isAfter(latest)) now = latest.plus(1, ChronoUnit.MICROS);
    var grade = Grade.human(attempt, score, feedback, user.id(), now);
    submissions.record(entry, grade);
    submissions.updateStatus(session, entries, now);
    return mapper.grade(grade);
  }

  @Transactional
  public SessionView.AttemptView regrade(CurrentUser user, UUID id) {
    UUID sessionId = visibleSession(user, id);
    submissions.lock(sessionId);
    var attempt = SubmitService.entry(submissions.lockedEntries(sessionId), id).attempt();
    attempt.retryGrading();
    submissions.enqueue(attempt);
    return mapper.attempt(attempt, false);
  }

  private UUID visibleSession(CurrentUser user, UUID id) {
    UUID sessionId =
        attempts.sessionOf(id).orElseThrow(() -> new NotFoundException("Attempt not found"));
    sessions.requireVisible(user, sessionId);
    return sessionId;
  }
}
