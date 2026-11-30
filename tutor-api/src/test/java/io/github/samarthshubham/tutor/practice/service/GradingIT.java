package io.github.samarthshubham.tutor.practice.service;

import static org.assertj.core.api.Assertions.*;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.jayway.jsonpath.JsonPath;
import io.github.samarthshubham.tutor.ai.fake.FakeChatModel;
import io.github.samarthshubham.tutor.practice.api.*;
import io.github.samarthshubham.tutor.support.IntegrationTest;
import io.github.samarthshubham.tutor.support.TestJwt;
import java.net.SocketTimeoutException;
import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.ConcurrentLinkedQueue;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.*;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.event.TransactionalEventListener;

@Import(GradingIT.Events.class)
class GradingIT extends IntegrationTest {
  @Autowired MockMvc mvc;
  @Autowired JdbcTemplate jdbc;
  @Autowired GradingListener listener;
  @Autowired FakeChatModel model;
  @Autowired Grades grades;
  String student = TestJwt.bearer("student-" + UUID.randomUUID(), "STUDENT");
  String teacher = TestJwt.bearer("teacher-" + UUID.randomUUID(), "TEACHER");
  String session, mcq, written, topic, studentId;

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

  @BeforeEach
  void createSession() throws Exception {
    studentId = field(request(student, get("/api/me"), null), "$.id");
    String course =
        field(
            request(
                teacher,
                post("/api/courses"),
                """
                {"title":"Grading practice","subject":"Biology","gradeLevel":8}
                """),
            "$.id");
    topic =
        field(
            request(
                teacher,
                post("/api/courses/" + course + "/topics"),
                """
                {"name":"Plant energy"}
                """),
            "$.id");
    request(
            teacher,
            post("/api/courses/" + course + "/enrollments"),
            "{\"studentId\":\"" + studentId + "\"}")
        .andExpect(status().isCreated());
    request(
            teacher,
            post("/api/questions"),
            """
            {"type":"MCQ","courseId":"%s","topicId":"%s","difficulty":1,"stem":"Which organ absorbs water?","options":["Root","Leaf","Flower","Seed"],"correctOption":0}
            """
                .formatted(course, topic))
        .andExpect(status().isCreated());
    request(
            teacher,
            post("/api/questions"),
            """
            {"type":"WRITING","courseId":"%s","topicId":"%s","difficulty":2,"stem":"Explain why a leaf needs light.","referenceAnswer":"Light provides energy for photosynthesis.","rubric":[{"criterion":"Energy source","maxPoints":4}]}
            """
                .formatted(course, topic))
        .andExpect(status().isCreated());
    var created =
        request(
                student,
                post("/api/practice-sessions"),
                """
                {"mode":"SELF","topicId":"%s","courseId":"%s","questionCount":2}
                """
                    .formatted(topic, course))
            .andExpect(status().isCreated());
    session = field(created, "$.id");
    mcq = field(created, "$.items[0].attempt.id");
    written = field(created, "$.items[1].attempt.id");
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

  private void submitWritten() throws Exception {
    request(student, post(path(written) + "/submit"), "{\"answerText\":\"Leaves need light.\"}")
        .andExpect(status().isAccepted())
        .andExpect(jsonPath("$.status").value("GRADING"));
  }

  private ResultActions awaitStatus(String expected) throws Exception {
    await()
        .atMost(Duration.ofSeconds(15))
        .untilAsserted(() ->
            request(student, get(path(written)), null)
                .andExpect(jsonPath("$.status").value(expected)));
    return request(student, get(path(written)), null);
  }

  private static String path(String id) {
    return "/api/attempts/" + id;
  }

  private ResultActions request(String token, MockHttpServletRequestBuilder builder, String body)
      throws Exception {
    if (body != null) builder.contentType(MediaType.APPLICATION_JSON).content(body);
    return mvc.perform(builder.header(HttpHeaders.AUTHORIZATION, token));
  }

  private String field(ResultActions response, String path) throws Exception {
    return JsonPath.read(response.andReturn().getResponse().getContentAsString(), path);
  }
}
