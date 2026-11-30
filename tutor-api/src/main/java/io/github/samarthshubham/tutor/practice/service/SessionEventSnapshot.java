package io.github.samarthshubham.tutor.practice.service;

import io.github.samarthshubham.tutor.common.api.NotFoundException;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.identity.api.Role;
import io.github.samarthshubham.tutor.practice.domain.PracticeSessionRepository;
import io.github.samarthshubham.tutor.practice.domain.SessionStatus;
import java.math.BigDecimal;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
class SessionEventSnapshot {
  record AttemptGrade(UUID gradeId, UUID attemptId, BigDecimal score) {}

  record Snapshot(List<AttemptGrade> attempts, BigDecimal averageScore) {}

  private final PracticeSessionRepository sessions;

  SessionEventSnapshot(PracticeSessionRepository sessions) {
    this.sessions = sessions;
  }

  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Snapshot forStudent(CurrentUser user, UUID id) {
    return read(id, user);
  }

  @Transactional(
      readOnly = true,
      propagation = Propagation.REQUIRES_NEW,
      isolation = Isolation.REPEATABLE_READ)
  public Snapshot afterCommit(UUID id) {
    return read(id, null);
  }

  private Snapshot read(UUID id, CurrentUser user) {
    var session =
        sessions.findById(id).orElseThrow(() -> new NotFoundException("Session not found"));
    if (user != null
        && (user.role() != Role.STUDENT || !user.id().equals(session.getStudentId()))) {
      throw new NotFoundException("Session not found");
    }
    var grades =
        sessions.entries(List.of(id)).stream()
            .map(entry -> {
              var attempt = entry.attempt();
              var grade = attempt.effectiveGrade();
              return grade == null
                  ? null
                  : new AttemptGrade(grade.getId(), attempt.getId(), grade.getScore());
            })
            .filter(Objects::nonNull)
            .toList();
    return new Snapshot(
        grades, session.getStatus() == SessionStatus.GRADED ? session.getAverageScore() : null);
  }
}
