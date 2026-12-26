package io.github.samarthshubham.tutor.course;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.doAnswer;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import io.github.samarthshubham.tutor.ai.api.ContentIndexer;
import io.github.samarthshubham.tutor.support.IntegrationTest;
import io.github.samarthshubham.tutor.support.TestJwt;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

class CourseDeletionIT extends IntegrationTest {

  private static final UUID SCHOOL = UUID.fromString("00000000-0000-0000-0000-000000000001");

  @Autowired MockMvc mvc;
  @Autowired JdbcTemplate jdbc;
  @MockitoSpyBean ContentIndexer indexer;

  private String admin;
  private String teacher;
  private UUID teacherId;
  private UUID studentId;

  @BeforeEach
  void signIn() throws Exception {
    String run = UUID.randomUUID().toString().substring(0, 8);
    admin = TestJwt.bearer("admin-" + run, "ADMIN");
    teacher = TestJwt.bearer("teacher-" + run, "TEACHER");
    signIn(admin);
    teacherId = signIn(teacher);
    studentId = signIn(TestJwt.bearer("student-" + run, "STUDENT"));
  }

  @Test
  void deletesAnArchivedCourseWithEveryConnectedRowAndLeavesOtherCoursesAlone() throws Exception {
    Graph doomed = graph();
    Graph kept = graph();
    archive(doomed.course);

    perform(admin, delete("/api/courses/" + doomed.course)).andExpect(status().isNoContent());

    assertThat(rows(doomed)).allSatisfy((table, count) -> assertThat(count).as(table).isZero());
    assertThat(rows(kept)).allSatisfy((table, count) -> assertThat(count).as(table).isPositive());
    perform(admin, delete("/api/courses/" + doomed.course)).andExpect(status().isNotFound());
  }

  @Test
  void refusesActiveCoursesRunningWorkAndOtherSchools() throws Exception {
    Graph graph = graph();
    perform(admin, delete("/api/courses/" + graph.course)).andExpect(status().isConflict());

    archive(graph.course);
    jdbc.update("update attempt set status = 'GRADING' where id = ?", graph.attempt);
    perform(admin, delete("/api/courses/" + graph.course)).andExpect(status().isConflict());
    jdbc.update("update attempt set status = 'GRADED' where id = ?", graph.attempt);
    jdbc.update("update lesson_index set status = 'INDEXING' where lesson_id = ?", graph.lesson);
    perform(admin, delete("/api/courses/" + graph.course)).andExpect(status().isConflict());
    jdbc.update("update lesson_index set status = 'INDEXED' where lesson_id = ?", graph.lesson);

    String foreignAdmin = TestJwt.bearer("foreign-admin-" + UUID.randomUUID(), "ADMIN");
    UUID foreignAdminId = signIn(foreignAdmin);
    UUID foreignSchool = UUID.randomUUID();
    jdbc.update(
        "insert into school (id, name, created_at) values (?, ?, now())",
        foreignSchool,
        "Other school");
    try {
      jdbc.update("update app_user set school_id = ? where id = ?", foreignSchool, foreignAdminId);
      perform(foreignAdmin, delete("/api/courses/" + graph.course))
          .andExpect(status().isNotFound());
    } finally {
      jdbc.update("update app_user set school_id = ? where id = ?", SCHOOL, foreignAdminId);
      jdbc.update("delete from school where id = ?", foreignSchool);
    }
    assertThat(rows(graph)).allSatisfy((table, count) -> assertThat(count).as(table).isPositive());
  }

  @Test
  void rollsTheWholeDeleteBackWhenALaterStepFails() throws Exception {
    Graph graph = graph();
    archive(graph.course);
    doAnswer(
            invocation -> {
              invocation.callRealMethod();
              throw new IllegalStateException("index store unavailable");
            })
        .when(indexer)
        .remove(graph.lesson);

    perform(admin, delete("/api/courses/" + graph.course))
        .andExpect(status().isInternalServerError());

    assertThat(rows(graph)).allSatisfy((table, count) -> assertThat(count).as(table).isPositive());
  }

  private Graph graph() throws Exception {
    Graph g = new Graph();
    String body =
        perform(
                teacher,
                post("/api/courses")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(
                        "{\"title\":\"Delete %s\",\"subject\":\"Science\",\"gradeLevel\":8}"
                            .formatted(UUID.randomUUID())))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    g.course = UUID.fromString(JsonPath.read(body, "$.id"));
    String topic =
        perform(
                teacher,
                post("/api/courses/" + g.course + "/topics")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"name\":\"Cells\"}"))
            .andExpect(status().isCreated())
            .andReturn()
            .getResponse()
            .getContentAsString();
    g.topic = UUID.fromString(JsonPath.read(topic, "$.id"));
    perform(
            teacher,
            post("/api/courses/" + g.course + "/enrollments")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"studentId\":\"%s\"}".formatted(studentId)))
        .andExpect(status().isCreated());

    jdbc.update(
        """
        insert into lesson (id, course_id, topic_id, author_id, title, body_markdown, status,
          published_version, published_at, created_at, updated_at, version)
        values (?, ?, ?, ?, 'Cells', 'Body', 'PUBLISHED', 1, now(), now(), now(), 0)
        """,
        g.lesson,
        g.course,
        g.topic,
        teacherId);
    jdbc.update(
        """
        insert into lesson_version (id, lesson_id, version, topic_id, title, body_markdown,
          published_by, created_at)
        values (?, ?, 1, ?, 'Cells', 'Body', ?, now())
        """,
        UUID.randomUUID(),
        g.lesson,
        g.topic,
        teacherId);
    jdbc.update(
        """
        insert into lesson_index (lesson_id, version, status, chunk_count, created_at, updated_at)
        values (?, 1, 'INDEXED', 1, now(), now())
        """,
        g.lesson);
    jdbc.update(
        """
        insert into vector_store (id, content, metadata, embedding)
        values (?, 'Cells', cast(? as json), cast(array_fill(0.1, array[768]) as vector))
        """,
        UUID.randomUUID(),
        "{\"lessonId\":\"%s\",\"courseId\":\"%s\"}".formatted(g.lesson, g.course));
    jdbc.update(
        """
        insert into generation_job (id, requested_by, course_id, lesson_id, topic_id, type,
          difficulty, count, status, created_at)
        values (?, ?, ?, ?, ?, 'SHORT', 2, 1, 'DONE', now())
        """,
        g.job,
        teacherId,
        g.course,
        g.lesson,
        g.topic);
    jdbc.update(
        """
        insert into question (id, course_id, topic_id, lesson_id, generation_job_id, type,
          difficulty, stem, reference_answer, source, status, created_by, created_at, updated_at,
          version)
        values (?, ?, ?, ?, ?, 'SHORT', 2, 'What is a cell?', 'A unit', 'AI', 'APPROVED', ?,
          now(), now(), 0)
        """,
        g.question,
        g.course,
        g.topic,
        g.lesson,
        g.job,
        teacherId);
    jdbc.update(
        """
        insert into practice_session (id, student_id, course_id, mode, title, status, created_at)
        values (?, ?, ?, 'SELF', 'Practice', 'GRADED', now())
        """,
        g.session,
        studentId,
        g.course);
    jdbc.update(
        "insert into session_item (session_id, position, question_id) values (?, 1, ?)",
        g.session,
        g.question);
    jdbc.update(
        """
        insert into attempt (id, session_id, question_id, student_id, status, answer_text,
          submitted_at, created_at, version)
        values (?, ?, ?, ?, 'GRADED', 'A unit', now(), now(), 0)
        """,
        g.attempt,
        g.session,
        g.question,
        studentId);
    jdbc.update(
        """
        insert into grade (id, attempt_id, source, score, created_at)
        values (?, ?, 'AI', 80, now())
        """,
        UUID.randomUUID(),
        g.attempt);
    jdbc.update(
        """
        insert into topic_mastery (student_id, topic_id, mastery, attempts, last_attempt_id,
          created_at, updated_at)
        values (?, ?, 0.8, 1, ?, now(), now())
        """,
        studentId,
        g.topic,
        g.attempt);
    jdbc.update(
        """
        insert into chat_conversation (id, student_id, course_id, title, created_at, updated_at)
        values (?, ?, ?, 'Cells', now(), now())
        """,
        g.conversation,
        studentId,
        g.course);
    jdbc.update(
        """
        insert into spring_ai_chat_memory (conversation_id, content, type, "timestamp", sequence_id)
        values (?, 'Hi', 'USER', now(), 1)
        """,
        g.conversation.toString());
    for (var subject :
        Map.of(
                "LESSON_PUBLISHED", g.lesson,
                "SESSION_GRADED", g.session,
                "ATTEMPT_GRADED", g.attempt,
                "QUESTIONS_GENERATED", g.job)
            .entrySet()) {
      jdbc.update(
          """
          insert into notification (id, user_id, type, title, body, dedupe_key, created_at)
          values (?, ?, ?, 'Title', 'Body', ?, now())
          """,
          UUID.randomUUID(),
          studentId,
          subject.getKey(),
          subject.getKey() + ":" + subject.getValue());
    }
    return g;
  }

  private Map<String, Integer> rows(Graph g) {
    var counts = new LinkedHashMap<String, Integer>();
    count(counts, "course", "select count(*) from course where id = ?", g.course);
    count(counts, "topic", "select count(*) from topic where course_id = ?", g.course);
    count(counts, "enrollment", "select count(*) from enrollment where course_id = ?", g.course);
    count(counts, "lesson", "select count(*) from lesson where course_id = ?", g.course);
    count(
        counts,
        "lesson_version",
        "select count(*) from lesson_version where lesson_id = ?",
        g.lesson);
    count(
        counts, "lesson_index", "select count(*) from lesson_index where lesson_id = ?", g.lesson);
    count(
        counts,
        "vector_store",
        "select count(*) from vector_store where metadata ->> 'lessonId' = ?",
        g.lesson.toString());
    count(counts, "generation_job", "select count(*) from generation_job where id = ?", g.job);
    count(counts, "question", "select count(*) from question where id = ?", g.question);
    count(
        counts,
        "practice_session",
        "select count(*) from practice_session where id = ?",
        g.session);
    count(
        counts,
        "session_item",
        "select count(*) from session_item where session_id = ?",
        g.session);
    count(counts, "attempt", "select count(*) from attempt where id = ?", g.attempt);
    count(counts, "grade", "select count(*) from grade where attempt_id = ?", g.attempt);
    count(
        counts, "topic_mastery", "select count(*) from topic_mastery where topic_id = ?", g.topic);
    count(
        counts,
        "chat_conversation",
        "select count(*) from chat_conversation where id = ?",
        g.conversation);
    count(
        counts,
        "spring_ai_chat_memory",
        "select count(*) from spring_ai_chat_memory where conversation_uuid = ?",
        g.conversation);
    count(
        counts,
        "notification",
        "select count(*) from notification where split_part(dedupe_key, ':', 2) in (?, ?, ?, ?)",
        g.lesson.toString(),
        g.session.toString(),
        g.attempt.toString(),
        g.job.toString());
    return counts;
  }

  private void count(Map<String, Integer> counts, String table, String query, Object... args) {
    counts.put(table, jdbc.queryForObject(query, Integer.class, args));
  }

  private void archive(UUID course) throws Exception {
    perform(teacher, post("/api/courses/" + course + "/archive")).andExpect(status().isOk());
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

  private static final class Graph {
    UUID course;
    UUID topic;
    final UUID lesson = UUID.randomUUID();
    final UUID job = UUID.randomUUID();
    final UUID question = UUID.randomUUID();
    final UUID session = UUID.randomUUID();
    final UUID attempt = UUID.randomUUID();
    final UUID conversation = UUID.randomUUID();
  }
}
