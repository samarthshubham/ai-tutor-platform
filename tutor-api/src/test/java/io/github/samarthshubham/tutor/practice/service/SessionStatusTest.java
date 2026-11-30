package io.github.samarthshubham.tutor.practice.service;

import static org.assertj.core.api.Assertions.*;

import io.github.samarthshubham.tutor.practice.domain.*;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.Test;

class SessionStatusTest {
  @Test
  void rollsUpOnlyAfterEveryAttemptReachesTheRequiredState() {
    var session =
        new PracticeSession(
            UUID.randomUUID(),
            UUID.randomUUID(),
            PracticeMode.SELF,
            "Practice",
            null,
            null,
            Instant.EPOCH);
    var a = new Attempt(session.getId(), UUID.randomUUID(), session.getStudentId(), Instant.EPOCH);
    var b = new Attempt(session.getId(), UUID.randomUUID(), session.getStudentId(), Instant.EPOCH);
    var items =
        List.of(
            new SessionEntry(session.getId(), 1, null, a),
            new SessionEntry(session.getId(), 2, null, b));
    a.submit(null, 0, Instant.EPOCH);
    a.recordGrade(Grade.automatic(a, false, Instant.EPOCH));
    session.updateStatus(items, Instant.EPOCH);
    assertThat(session.getStatus()).isEqualTo(SessionStatus.IN_PROGRESS);
    b.submit(null, 1, Instant.EPOCH);
    session.updateStatus(items, Instant.EPOCH);
    assertThat(session.getStatus()).isEqualTo(SessionStatus.SUBMITTED);
    b.recordGrade(Grade.automatic(b, true, Instant.EPOCH));
    session.updateStatus(items, Instant.EPOCH);
    assertThat(session.getStatus()).isEqualTo(SessionStatus.GRADED);
    assertThat(session.getAverageScore()).isEqualByComparingTo("50.00");
  }
}
