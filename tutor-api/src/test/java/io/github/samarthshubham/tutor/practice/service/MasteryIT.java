package io.github.samarthshubham.tutor.practice.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import io.github.samarthshubham.tutor.mastery.api.MasteryQuery;
import io.github.samarthshubham.tutor.practice.api.AttemptGraded;
import io.github.samarthshubham.tutor.support.TestJwt;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.datasource.init.ScriptUtils;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

class MasteryIT extends GradingScenario {
  @Autowired ApplicationEventPublisher events;
  @Autowired MasteryQuery mastery;

  @Test
  void projectsSubmittedGradesAndReplacesAnOverrideWithoutDoubleCounting() throws Exception {
    var course = course();
    submitChoice(mcq, 0);
    assertThat(mastery.masteryByTopic(UUID.fromString(studentId), course))
        .containsExactlyEntriesOf(Map.of(UUID.fromString(topic), 1.0));

    submitWritten();
    awaitStatus("GRADED");
    request(
            teacher,
            post(path(written) + "/grade-override"),
            "{\"score\":40,\"feedback\":\"Explain how light changes what the plant stores.\"}")
        .andExpect(status().isOk());
    request(student, masteryOf(studentId, course), null)
        .andExpect(jsonPath("$[0].mastery").value(0.82))
        .andExpect(jsonPath("$[0].attempts").value(2));

    request(
            teacher,
            post(path(written) + "/grade-override"),
            "{\"score\":90,\"feedback\":\"The explanation identifies how the plant uses light.\"}")
        .andExpect(status().isOk());
    var before =
        jdbc.queryForMap(
            "select * from topic_mastery where student_id = ?::uuid and topic_id = ?::uuid",
            studentId,
            topic);
    events.publishEvent(
        new AttemptGraded(
            UUID.fromString(written),
            UUID.fromString(session),
            UUID.fromString(studentId),
            UUID.fromString(topic),
            new BigDecimal("40"),
            "HUMAN"));
    assertThat(
            jdbc.queryForMap(
                "select * from topic_mastery where student_id = ?::uuid and topic_id = ?::uuid",
                studentId,
                topic))
        .isEqualTo(before);
    request(student, masteryOf(studentId, course), null)
        .andExpect(jsonPath("$[0].mastery").value(0.97))
        .andExpect(jsonPath("$[0].attempts").value(2));
  }

  @Test
  void countsTenGradesCommittedConcurrentlyFromSeparateSessions() throws Exception {
    var attempts = new ArrayList<String>();
    attempts.add(mcq);
    for (int i = 1; i < 10; i++) attempts.add(anotherChoiceAttempt());
    var start = new CountDownLatch(1);

    try (var pool = Executors.newFixedThreadPool(attempts.size())) {
      var completed = new ArrayList<Future<Void>>();
      for (var attempt : attempts) {
        completed.add(
            pool.submit(() -> {
              start.await();
              submitChoice(attempt, 0);
              return null;
            }));
      }
      start.countDown();
      for (var result : completed) result.get(20, TimeUnit.SECONDS);
    }

    request(student, masteryOf(studentId, course()), null)
        .andExpect(jsonPath("$[0].mastery").value(1.0))
        .andExpect(jsonPath("$[0].attempts").value(10));
  }

  @Test
  void listsAttemptedTopicsForLinkedParentAndHidesOtherStudentsAndCourses() throws Exception {
    var course = course();
    request(student, masteryOf(studentId, course), null).andExpect(jsonPath("$").isEmpty());
    request(teacher, post("/api/courses/" + course + "/topics"), "{\"name\":\"Cell transport\"}")
        .andExpect(status().isCreated());
    submitChoice(mcq, 1);

    String parent = TestJwt.bearer("parent-" + UUID.randomUUID(), "PARENT");
    String parentId = field(request(parent, get("/api/me"), null), "$.id");
    request(parent, masteryOf(studentId, course), null).andExpect(status().isNotFound());
    String admin = TestJwt.bearer("admin-" + UUID.randomUUID(), "ADMIN");
    request(
            admin,
            post("/api/guardian-links"),
            "{\"parentId\":\"%s\",\"studentId\":\"%s\"}".formatted(parentId, studentId))
        .andExpect(status().isCreated());
    request(parent, masteryOf(studentId, course), null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.length()").value(1))
        .andExpect(jsonPath("$[0].topicId").value(topic))
        .andExpect(jsonPath("$[0].topicName").value("Plant energy"))
        .andExpect(jsonPath("$[0].mastery").value(0.0))
        .andExpect(jsonPath("$[0].band").value("BEGINNING"))
        .andExpect(jsonPath("$[0].updatedAt").isNotEmpty());

    for (var role : new String[] {"STUDENT", "TUTOR", "TEACHER"}) {
      var outsider = TestJwt.bearer("outsider-" + UUID.randomUUID(), role);
      request(outsider, masteryOf(studentId, course), null).andExpect(status().isNotFound());
    }
    request(parent, masteryOf(studentId, UUID.randomUUID()), null).andExpect(status().isNotFound());
  }

  @Test
  void overrideKeepsOriginalGradingOrderInLiveMasteryAndBackfill() throws Exception {
    submitWritten();
    awaitStatus("GRADED");
    submitChoice(mcq, 0);
    request(
            teacher,
            post(path(written) + "/grade-override"),
            "{\"score\":60,\"feedback\":\"Include evidence to support the explanation.\"}")
        .andExpect(status().isOk());

    request(student, masteryOf(studentId, course()), null)
        .andExpect(jsonPath("$[0].mastery").value(0.72))
        .andExpect(jsonPath("$[0].attempts").value(2));

    var projected =
        jdbc.execute(
            (ConnectionCallback<Map<String, Object>>)
                connection -> {
                  try (var statement = connection.createStatement()) {
                    connection.setAutoCommit(false);
                    statement.execute("create schema pre_mastery");
                    statement.execute("set local search_path to pre_mastery, public");
                    for (var table :
                        new String[] {"app_user", "topic", "question", "attempt", "grade"}) {
                      statement.execute(
                          "create table "
                              + table
                              + " (like public."
                              + table
                              + " including indexes)");
                      statement.execute("insert into " + table + " select * from public." + table);
                    }
                    ScriptUtils.executeSqlScript(
                        connection, new ClassPathResource("db/migration/V11__mastery.sql"));
                    try (var row =
                        statement.executeQuery(
                            "select mastery, attempts, last_attempt_id from topic_mastery where student_id = '%s' and topic_id = '%s'"
                                .formatted(studentId, topic))) {
                      assertThat(row.next()).isTrue();
                      return Map.of(
                          "mastery",
                          row.getBigDecimal("mastery"),
                          "attempts",
                          row.getInt("attempts"),
                          "lastAttempt",
                          row.getObject("last_attempt_id"));
                    }
                  } finally {
                    connection.rollback();
                    connection.setAutoCommit(true);
                  }
                });
    assertThat(projected)
        .containsAllEntriesOf(
            Map.of(
                "mastery",
                new BigDecimal("0.720"),
                "attempts",
                2,
                "lastAttempt",
                UUID.fromString(mcq)));
  }

  private UUID course() {
    return jdbc.queryForObject(
        "select course_id from practice_session where id = ?::uuid", UUID.class, session);
  }

  private MockHttpServletRequestBuilder masteryOf(String student, UUID course) {
    return get("/api/students/" + student + "/mastery").param("courseId", course.toString());
  }

  private void submitChoice(String attempt, int option) throws Exception {
    request(student, post(path(attempt) + "/submit"), "{\"selectedOption\":" + option + "}")
        .andExpect(status().isAccepted());
  }

  private String anotherChoiceAttempt() {
    var anotherSession = UUID.randomUUID();
    var anotherAttempt = UUID.randomUUID();
    var question =
        jdbc.queryForObject("select question_id from attempt where id = ?::uuid", UUID.class, mcq);
    jdbc.update(
        """
        insert into practice_session (id, student_id, course_id, mode, title, status, created_at)
        select ?, student_id, course_id, mode, title, 'IN_PROGRESS', created_at
        from practice_session where id = ?::uuid
        """,
        anotherSession,
        session);
    jdbc.update(
        "insert into session_item (session_id, position, question_id) values (?, 1, ?)",
        anotherSession,
        question);
    jdbc.update(
        """
        insert into attempt (id, session_id, question_id, student_id, status, created_at, version)
        values (?, ?, ?, ?::uuid, 'DRAFT', now(), 0)
        """,
        anotherAttempt,
        anotherSession,
        question,
        studentId);
    return anotherAttempt.toString();
  }
}
