package io.github.samarthshubham.tutor.practice.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import io.github.samarthshubham.tutor.ai.fake.FakeChatModel;
import io.github.samarthshubham.tutor.support.IntegrationTest;
import io.github.samarthshubham.tutor.support.TestJwt;
import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.task.AsyncTaskExecutor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

class AdaptivePracticeIT extends IntegrationTest {
  private static final String SESSIONS = "/api/practice-sessions";
  private static final String QUESTIONS = "/api/questions";

  @Autowired MockMvc mvc;
  @Autowired JdbcTemplate jdbc;

  @Autowired
  @Qualifier("questionGenerationExecutor")
  AsyncTaskExecutor teacherGeneration;

  private final String teacher = token("teacher", "TEACHER");
  private final String student = token("student", "STUDENT");
  private final String outsider = token("outsider", "STUDENT");
  private String course;
  private String studentId;

  @BeforeEach
  void createCourse() throws Exception {
    studentId = id(request(student, get("/api/me"), null).andExpect(status().isOk()));
    course =
        id(
            request(
                    teacher,
                    post("/api/courses"),
                    """
                    {"title":"Adaptive science","subject":"Biology","gradeLevel":8}
                    """)
                .andExpect(status().isCreated()));
    request(
            teacher,
            post("/api/courses/" + course + "/enrollments"),
            "{\"studentId\":\"%s\"}".formatted(studentId))
        .andExpect(status().isCreated());
  }

  @Test
  void choosesNearestUnattemptedBankQuestionInEachPlannedTopic() throws Exception {
    String respiration = topic("Respiration");
    String photosynthesis = topic("Photosynthesis");
    String unpublished = topic("Food chains");
    publishLesson(respiration);
    publishLesson(photosynthesis);
    mastery(respiration, 0.31);
    mastery(photosynthesis, 0.64);
    String attempted = question(respiration, "Which gas is consumed in aerobic respiration?", 1);
    String fallback = question(respiration, "Which process releases energy from glucose?", 3);
    String exact = question(photosynthesis, "What captures energy from sunlight?", 3);
    question(unpublished, "What eats a primary consumer?", 3);

    var initial =
        request(
                student,
                post(SESSIONS),
                """
                {"courseId":"%s","mode":"SELF","topicId":"%s","questionCount":1}
                """
                    .formatted(course, respiration))
            .andExpect(status().isCreated());
    initial.andExpect(jsonPath("$.items[0].question.id").value(attempted));

    adaptive(student, 2)
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.mode").value("ADAPTIVE"))
        .andExpect(jsonPath("$.items.length()").value(2))
        .andExpect(jsonPath("$.items[0].question.id").value(fallback))
        .andExpect(jsonPath("$.items[1].question.id").value(exact));
    adaptive(outsider, 2).andExpect(status().isNotFound());
  }

  @Test
  void generatesAdaptiveDraftWhileTeacherExecutorIsBusy() throws Exception {
    var started = new CountDownLatch(1);
    var release = new CountDownLatch(1);
    var teacherJob =
        teacherGeneration.submit(() -> {
          started.countDown();
          return release.await(45, TimeUnit.SECONDS);
        });
    try {
      assertThat(started.await(5, TimeUnit.SECONDS)).isTrue();
      verifyGeneratedDraftVisibility();
    } finally {
      release.countDown();
      teacherJob.get(5, TimeUnit.SECONDS);
    }
  }

  @Test
  void rejectsAnExplicitTopicInAdaptiveMode() throws Exception {
    request(
            student,
            post(SESSIONS),
            """
            {"courseId":"%s","mode":"ADAPTIVE","topicId":"%s","questionCount":1}
            """
                .formatted(course, topic("Respiration")))
        .andExpect(status().isBadRequest());
  }

  @Test
  void conflictsWhenNoQuestionsCanBeSelected() throws Exception {
    adaptive(student, 1).andExpect(status().isConflict());
  }

  private void verifyGeneratedDraftVisibility() throws Exception {
    var respiration = topic("Respiration");
    publishLesson(respiration);
    var started =
        adaptive(student, 1)
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.items[0].question.aiGenerated").value(true))
            .andExpect(jsonPath("$.items[0].question.awaitingReview").value(true))
            .andExpect(jsonPath("$.items[0].question.difficulty").value(3))
            .andExpect(jsonPath("$.items[0].question.referenceAnswer").doesNotHaveJsonPath());
    String session = id(started);
    String draftId = field(started, "$.items[0].question.id");
    request(teacher, get(QUESTIONS).param("courseId", course).param("status", "DRAFT"), null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.content[0].id").value(draftId))
        .andExpect(jsonPath("$.content[0].status").value("DRAFT"))
        .andExpect(jsonPath("$.content[0].source").value("AI"));
    request(teacher, get(SESSIONS + "/" + session), null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items").isEmpty());
    request(outsider, get(SESSIONS + "/" + session), null).andExpect(status().isNotFound());
    request(student, get(QUESTIONS + "/" + draftId), null).andExpect(status().isForbidden());
    assertThat(
            jdbc.queryForObject(
                "select model from question where id = ?", String.class, UUID.fromString(draftId)))
        .isEqualTo(FakeChatModel.MODEL);
    request(teacher, post(QUESTIONS + "/" + draftId + "/approve"), null).andExpect(status().isOk());
    request(student, get(SESSIONS + "/" + session), null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].question.aiGenerated").value(true))
        .andExpect(jsonPath("$.items[0].question.awaitingReview").value(false));
  }

  private ResultActions adaptive(String actor, int count) throws Exception {
    return request(
        actor,
        post(SESSIONS),
        """
        {"courseId":"%s","mode":"ADAPTIVE","questionCount":%d}
        """
            .formatted(course, count));
  }

  private void mastery(String topic, double value) {
    jdbc.update(
        """
        insert into topic_mastery(student_id, topic_id, mastery, attempts, created_at, updated_at)
        values (?, ?, ?, 1, now(), now())
        """,
        UUID.fromString(studentId),
        UUID.fromString(topic),
        value);
  }

  private String topic(String name) throws Exception {
    return id(
        request(
                teacher,
                post("/api/courses/" + course + "/topics"),
                "{\"name\":\"%s\"}".formatted(name))
            .andExpect(status().isCreated()));
  }

  private String question(String topicId, String stem, int difficulty) throws Exception {
    return id(
        request(
                teacher,
                post(QUESTIONS),
                """
                {"courseId":"%s","topicId":"%s","type":"MCQ","difficulty":%d,"stem":"%s",
                 "options":["First","Second","Third","Fourth"],"correctOption":0}
                """
                    .formatted(course, topicId, difficulty, stem))
            .andExpect(status().isCreated()));
  }

  private void publishLesson(String topicId) throws Exception {
    var lesson =
        id(
            request(
                    teacher,
                    post("/api/courses/" + course + "/lessons"),
                    """
                    {"topicId":"%s","title":"Energy from food","bodyMarkdown":"Respiration releases energy. Aerobic respiration consumes oxygen. Respiration produces carbon dioxide and water."}
                    """
                        .formatted(topicId))
                .andExpect(status().isCreated()));
    request(teacher, post("/api/lessons/" + lesson + "/submit"), null).andExpect(status().isOk());
    request(token("admin", "ADMIN"), post("/api/lessons/" + lesson + "/publish"), null)
        .andExpect(status().isOk());
    await()
        .atMost(Duration.ofSeconds(10))
        .untilAsserted(() ->
            request(teacher, get("/api/lessons/" + lesson + "/index-status"), null)
                .andExpect(jsonPath("$.status").value("INDEXED")));
  }

  private ResultActions request(String actor, MockHttpServletRequestBuilder request, String body)
      throws Exception {
    if (body != null) request.contentType(MediaType.APPLICATION_JSON).content(body);
    return mvc.perform(request.header(HttpHeaders.AUTHORIZATION, actor));
  }

  private static String token(String name, String role) {
    return TestJwt.bearer(name + "-" + UUID.randomUUID(), role);
  }

  private static String id(ResultActions response) throws Exception {
    return field(response, "$.id");
  }

  private static String field(ResultActions response, String path) throws Exception {
    return JsonPath.read(response.andReturn().getResponse().getContentAsString(), path);
  }
}
