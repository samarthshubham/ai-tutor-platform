package io.github.samarthshubham.tutor.practice.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import io.github.samarthshubham.tutor.practice.api.SessionDeleted;
import io.github.samarthshubham.tutor.support.IntegrationTest;
import io.github.samarthshubham.tutor.support.TestJwt;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

class SessionDeletionIT extends IntegrationTest {

  @Autowired MockMvc mvc;
  @Autowired JdbcTemplate jdbc;
  @Autowired ApplicationEventPublisher events;
  @Autowired TransactionTemplate transactions;

  private String admin;
  private UUID teacherId;
  private UUID studentId;
  private UUID course;
  private UUID topic;

  @BeforeEach
  void prepareCourse() throws Exception {
    String run = UUID.randomUUID().toString().substring(0, 8);
    admin = TestJwt.bearer("admin-" + run, "ADMIN");
    String teacher = TestJwt.bearer("teacher-" + run, "TEACHER");
    signIn(admin);
    teacherId = signIn(teacher);
    studentId = signIn(TestJwt.bearer("student-" + run, "STUDENT"));
    course =
        id(
            perform(
                teacher,
                post("/api/courses")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        "{\"title\":\"Sessions %s\",\"subject\":\"Science\",\"gradeLevel\":8}"
                            .formatted(run))));
    topic =
        id(
            perform(
                teacher,
                post("/api/courses/" + course + "/topics")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"name\":\"Cells\"}")));
  }

  @Test
  void deletesOneSessionAndRecalculatesMasteryFromTheGradesThatRemain() throws Exception {
    Session first = session(40);
    Session second = session(90);
    jdbc.update(
        """
        insert into topic_mastery (student_id, topic_id, mastery, attempts, last_attempt_id,
          created_at, updated_at)
        values (?, ?, 0.65, 2, ?, now(), now())
        """,
        studentId,
        topic,
        second.attempt);

    perform(admin, delete("/api/practice-sessions/" + first.id)).andExpect(status().isNoContent());

    assertThat(rowsOf(first)).isZero();
    assertThat(rowsOf(second)).isEqualTo(5);
    assertThat(
            jdbc.queryForMap(
                "select attempts, last_attempt_id from topic_mastery where student_id = ? and topic_id = ?",
                studentId,
                topic))
        .containsEntry("attempts", 1)
        .containsEntry("last_attempt_id", second.attempt);
    perform(admin, delete("/api/practice-sessions/" + first.id)).andExpect(status().isNotFound());

    perform(admin, delete("/api/practice-sessions/" + second.id)).andExpect(status().isNoContent());
    assertThat(
            jdbc.queryForObject(
                "select count(*) from topic_mastery where student_id = ? and topic_id = ?",
                Integer.class,
                studentId,
                topic))
        .isZero();
  }

  @Test
  void refusesWhileAnAnswerIsBeingGraded() throws Exception {
    Session session = session(70);
    jdbc.update("update attempt set status = 'GRADING' where id = ?", session.attempt);

    perform(admin, delete("/api/practice-sessions/" + session.id)).andExpect(status().isConflict());

    assertThat(rowsOf(session)).isEqualTo(5);
  }

  @Test
  void removesNotificationsForMoreSubjectsThanOneStatementCanBind() {
    Session session = session(70);
    List<UUID> attemptIds =
        Stream.concat(Stream.of(session.attempt), Stream.generate(UUID::randomUUID).limit(70_000))
            .toList();

    transactions.executeWithoutResult(status ->
        events.publishEvent(new SessionDeleted(session.id, studentId, attemptIds, List.of())));

    assertThat(
            jdbc.queryForObject(
                "select count(*) from notification where dedupe_key = ?",
                Integer.class,
                "SESSION_GRADED:" + session.id))
        .isZero();
  }

  @Test
  void hidesSessionsOfAnotherSchoolFromItsAdmin() throws Exception {
    Session session = session(70);
    String foreignAdmin = TestJwt.bearer("foreign-admin-" + UUID.randomUUID(), "ADMIN");
    UUID foreignAdminId = signIn(foreignAdmin);
    UUID foreignSchool = UUID.randomUUID();
    jdbc.update(
        "insert into school (id, name, created_at) values (?, ?, now())",
        foreignSchool,
        "Other school");
    try {
      jdbc.update("update app_user set school_id = ? where id = ?", foreignSchool, foreignAdminId);
      perform(foreignAdmin, delete("/api/practice-sessions/" + session.id))
          .andExpect(status().isNotFound());
    } finally {
      jdbc.update(
          "update app_user set school_id = (select school_id from app_user where id = ?)"
              + " where id = ?",
          studentId,
          foreignAdminId);
      jdbc.update("delete from school where id = ?", foreignSchool);
    }
    assertThat(rowsOf(session)).isEqualTo(5);
  }

  private Session session(int score) {
    Session s = new Session();
    UUID question = UUID.randomUUID();
    jdbc.update(
        """
        insert into question (id, course_id, topic_id, type, difficulty, stem, reference_answer,
          source, status, created_by, created_at, updated_at, version)
        values (?, ?, ?, 'SHORT', 2, ?, 'A unit', 'MANUAL', 'APPROVED', ?, now(), now(), 0)
        """,
        question,
        course,
        topic,
        "What is a cell? " + question,
        teacherId);
    jdbc.update(
        """
        insert into practice_session (id, student_id, course_id, mode, title, status, created_at)
        values (?, ?, ?, 'SELF', 'Practice', 'GRADED', now())
        """,
        s.id,
        studentId,
        course);
    jdbc.update(
        "insert into session_item (session_id, position, question_id) values (?, 1, ?)",
        s.id,
        question);
    jdbc.update(
        """
        insert into attempt (id, session_id, question_id, student_id, status, answer_text,
          submitted_at, created_at, version)
        values (?, ?, ?, ?, 'GRADED', 'A unit', now(), now(), 0)
        """,
        s.attempt,
        s.id,
        question,
        studentId);
    jdbc.update(
        "insert into grade (id, attempt_id, source, score, created_at) values (?, ?, 'AI', ?, now())",
        UUID.randomUUID(),
        s.attempt,
        score);
    jdbc.update(
        """
        insert into notification (id, user_id, type, title, body, dedupe_key, created_at)
        values (?, ?, 'SESSION_GRADED', 'Title', 'Body', ?, now())
        """,
        UUID.randomUUID(),
        studentId,
        "SESSION_GRADED:" + s.id);
    return s;
  }

  private int rowsOf(Session s) {
    return jdbc.queryForObject(
        """
        select (select count(*) from practice_session where id = :session)
          + (select count(*) from session_item where session_id = :session)
          + (select count(*) from attempt where id = :attempt)
          + (select count(*) from grade where attempt_id = :attempt)
          + (select count(*) from notification where dedupe_key = 'SESSION_GRADED:' || :session)
        """
            .replace(":session", "'" + s.id + "'")
            .replace(":attempt", "'" + s.attempt + "'"),
        Integer.class);
  }

  private UUID id(ResultActions created) throws Exception {
    String body =
        created.andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
    return UUID.fromString(JsonPath.read(body, "$.id"));
  }

  private ResultActions perform(String token, MockHttpServletRequestBuilder request)
      throws Exception {
    return mvc.perform(request.header(HttpHeaders.AUTHORIZATION, token));
  }

  private UUID signIn(String token) throws Exception {
    String body =
        perform(token, get("/api/me"))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();
    return UUID.fromString(JsonPath.read(body, "$.id"));
  }

  private static final class Session {
    final UUID id = UUID.randomUUID();
    final UUID attempt = UUID.randomUUID();
  }
}
