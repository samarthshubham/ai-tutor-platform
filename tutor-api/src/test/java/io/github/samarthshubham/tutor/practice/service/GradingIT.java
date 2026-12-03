package io.github.samarthshubham.tutor.practice.service;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import io.github.samarthshubham.tutor.ai.api.AiRateLimiter;
import io.github.samarthshubham.tutor.ai.fake.FakeChatModel;
import io.github.samarthshubham.tutor.practice.api.*;
import io.github.samarthshubham.tutor.support.TestJwt;
import java.net.SocketTimeoutException;
import java.util.UUID;
import java.util.concurrent.ConcurrentLinkedQueue;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.*;
import org.springframework.http.*;
import org.springframework.test.web.servlet.*;
import org.springframework.transaction.event.TransactionalEventListener;

@Import(GradingIT.Events.class)
class GradingIT extends GradingScenario {
  @Autowired GradingListener listener;
  @Autowired FakeChatModel model;
  @Autowired AiRateLimiter rateLimiter;
  @Autowired Grades grades;

  @TestConfiguration
  static class Events {
    @Bean
    Grades grades() {
      return new Grades();
    }
  }

  static class Grades {
    final ConcurrentLinkedQueue<AttemptGraded> events = new ConcurrentLinkedQueue<>();

    @TransactionalEventListener
    public void receive(AttemptGraded event) {
      events.add(event);
    }
  }

  @ParameterizedTest
  @ValueSource(strings = {"STUDENT", "TEACHER", "TUTOR", "PARENT"})
  void hidesAttemptsFromCallersWithoutAccess(String role) throws Exception {
    String caller = TestJwt.bearer("unrelated-" + UUID.randomUUID(), role);
    request(caller, get(path(written)), null).andExpect(status().isNotFound());
  }

  @Test
  void hidesBothSubmitTargetsFromAnotherStudent() throws Exception {
    String caller = TestJwt.bearer("student-" + UUID.randomUUID(), "STUDENT");
    request(caller, post(path(mcq) + "/submit"), "{\"selectedOption\":0}")
        .andExpect(status().isNotFound());
    request(caller, post("/api/practice-sessions/" + session + "/submit"), null)
        .andExpect(status().isNotFound());
    request(student, get(path(mcq)), null).andExpect(jsonPath("$.status").value("DRAFT"));
  }

  @ParameterizedTest
  @ValueSource(strings = {"TEACHER", "TUTOR", "PARENT"})
  void forbidsSubmitForNonStudentRoles(String role) throws Exception {
    String caller = TestJwt.bearer("unrelated-" + UUID.randomUUID(), role);
    request(caller, post(path(mcq) + "/submit"), "{\"selectedOption\":0}")
        .andExpect(status().isForbidden());
    request(caller, post("/api/practice-sessions/" + session + "/submit"), null)
        .andExpect(status().isForbidden());
  }

  @Test
  void submitsRollsUpAndEmitsOneEventPerCommittedGrade() throws Exception {
    request(student, post(path(mcq) + "/submit"), "{\"selectedOption\":0}")
        .andExpect(status().isAccepted())
        .andExpect(jsonPath("$.grade.score").value(100))
        .andExpect(jsonPath("$.grade.source").value("AUTO"));
    request(student, post(path(mcq) + "/submit"), "{}").andExpect(status().isConflict());
    request(student, put(path(mcq) + "/draft"), "{}").andExpect(status().isConflict());
    request(student, put(path(written) + "/draft"), "{\"draftText\":\"Light supplies energy.\"}")
        .andExpect(status().isOk());
    request(student, post("/api/practice-sessions/" + session + "/submit"), null)
        .andExpect(status().isAccepted())
        .andExpect(jsonPath("$.status").value("SUBMITTED"))
        .andExpect(jsonPath("$.items[0].question.correctOption").value(0))
        .andExpect(jsonPath("$.items[1].attempt.answerText").value("Light supplies energy."));
    awaitStatus("GRADED")
        .andExpect(jsonPath("$.grade.source").value("AI"))
        .andExpect(jsonPath("$.grade.score").value(50))
        .andExpect(jsonPath("$.grade.perCriterion.length()").value(1))
        .andExpect(jsonPath("$.grades").doesNotHaveJsonPath());
    request(teacher, get(path(written)), null).andExpect(jsonPath("$.grades.length()").value(1));
    request(student, get("/api/practice-sessions/" + session), null)
        .andExpect(jsonPath("$.status").value("GRADED"))
        .andExpect(jsonPath("$.averageScore").value(75));
    request(student, post("/api/practice-sessions/" + session + "/submit"), null)
        .andExpect(status().isConflict());
    UUID id = UUID.fromString(session);
    assertThat(grades.events.stream().filter(e -> e.sessionId().equals(id)))
        .hasSize(2)
        .allMatch(e -> e.topicId().toString().equals(topic));
    assertThat(
            jdbc.queryForMap(
                "select prompt_version,model from grade where attempt_id=?::uuid", written))
        .containsEntry("prompt_version", "grading.v1")
        .containsEntry("model", "fake");
  }

  @Test
  void sessionSubmitRejectsWrittenDraftsOverQuotaWithoutSubmittingAnyAttempt() throws Exception {
    UUID userId = UUID.fromString(studentId);
    for (int request = 0; request < 20; request++) {
      rateLimiter.check(userId);
    }

    request(student, post("/api/practice-sessions/" + session + "/submit"), null)
        .andExpect(status().isTooManyRequests())
        .andExpect(header().exists(HttpHeaders.RETRY_AFTER))
        .andExpect(jsonPath("$.code").value("RATE_LIMITED"));
    request(student, get(path(mcq)), null).andExpect(jsonPath("$.status").value("DRAFT"));
    request(student, get(path(written)), null).andExpect(jsonPath("$.status").value("DRAFT"));
    assertLogs("OK", 0);
  }

  @Test
  void invalidThenInvalidFailsWithoutPersistingGrade() throws Exception {
    model.enqueue("{}");
    model.enqueue("{}");
    submitWritten();
    awaitStatus("GRADING_FAILED").andExpect(jsonPath("$.grade").isEmpty());
    assertLogs("INVALID_OUTPUT", 2);
  }

  @Test
  void timeoutFailsAndIsAudited() throws Exception {
    model.failNext(new IllegalStateException(new SocketTimeoutException("timed out")));
    submitWritten();
    awaitStatus("GRADING_FAILED");
    assertLogs("TIMEOUT", 1);
  }

  @Test
  void startupFailsOnlyStalePendingGrades() throws Exception {
    jdbc.update(
        "update attempt set status='GRADING',submitted_at=now()-interval '11 minutes' where id=?::uuid",
        written);
    jdbc.update("update attempt set status='GRADING',submitted_at=now() where id=?::uuid", mcq);
    listener.recover();
    awaitStatus("GRADING_FAILED");
    request(student, get(path(mcq)), null).andExpect(jsonPath("$.status").value("GRADING"));
  }

  private void assertLogs(String outcome, int count) {
    assertThat(
            jdbc.queryForObject(
                "select count(*) from ai_call_log where feature='GRADING' and outcome=? and user_id=?::uuid",
                Integer.class,
                outcome,
                studentId))
        .isEqualTo(count);
  }
}
