package io.github.samarthshubham.tutor.practice.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.mockito.Mockito.doReturn;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import io.github.samarthshubham.tutor.ai.api.ExistingQuestions;
import io.github.samarthshubham.tutor.ai.api.TextEmbedder;
import io.github.samarthshubham.tutor.ai.fake.FakeChatModel;
import io.github.samarthshubham.tutor.identity.api.Role;
import io.github.samarthshubham.tutor.practice.api.QuestionQuery;
import io.github.samarthshubham.tutor.practice.api.QuestionsGenerated;
import io.github.samarthshubham.tutor.support.IntegrationTest;
import io.github.samarthshubham.tutor.support.TestJwt;
import java.time.Duration;
import java.util.Queue;
import java.util.UUID;
import java.util.concurrent.ConcurrentLinkedQueue;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.event.TransactionalEventListener;

@Import(QuestionGenerationIT.EventConfig.class)
class QuestionGenerationIT extends IntegrationTest {

  private static final String JOBS = "/api/question-generation-jobs";
  private static final String QUESTIONS = "/api/questions";

  @Autowired MockMvc mvc;
  @Autowired JdbcTemplate jdbc;
  @Autowired FakeChatModel model;
  @Autowired ExistingQuestions duplicates;
  @Autowired QuestionQuery bank;
  @Autowired GenerationJobRunner runner;
  @Autowired FinishedJobs finishedJobs;
  @MockitoSpyBean TextEmbedder embeddings;

  private String teacher;
  private String otherTeacher;
  private String course;
  private String topic;

  @BeforeEach
  void prepareCourse() throws Exception {
    teacher = "practice-teacher-" + UUID.randomUUID();
    otherTeacher = "other-" + teacher;
    course =
        id(
            teacher(
                    post("/api/courses"),
                    """
                    {"title":"Science","subject":"Biology","gradeLevel":8}
                    """)
                .andExpect(status().isCreated()));
    topic =
        id(
            teacher(
                    post("/api/courses/" + course + "/topics"),
                    """
                    {"name":"Plant cells"}
                    """)
                .andExpect(status().isCreated()));
  }

  @Test
  void generatesDraftsThenSkipsDuplicatesFromTheBank() throws Exception {
    String lesson = indexedLesson();
    UUID first = UUID.fromString(start(lesson, "WRITING", 2));
    awaitStatus(first, "DONE")
        .andExpect(jsonPath("$.createdCount").value(2))
        .andExpect(jsonPath("$.skippedDuplicates").value(0));

    var list =
        teacher(
            get(QUESTIONS)
                .param("courseId", course)
                .param("topicId", topic)
                .param("status", "DRAFT")
                .param("type", "WRITING")
                .param("source", "AI")
                .param("size", "1"));
    list.andExpect(status().isOk())
        .andExpect(jsonPath("$.totalElements").value(2))
        .andExpect(jsonPath("$.totalPages").value(2))
        .andExpect(jsonPath("$.content[0].promptVersion").value("question-generation.v1"))
        .andExpect(jsonPath("$.content[0].sourceChunkIds[0]").isString())
        .andExpect(jsonPath("$.content[0].rubric[0].maxPoints").value(2))
        .andExpect(jsonPath("$.content[0].correctOption").hasJsonPath());
    String questionId = JsonPath.read(body(list), "$.content[0].id");
    assertThat(duplicates.stemEmbeddings(UUID.fromString(course), "Plant cells"))
        .hasSize(2)
        .allSatisfy(vector -> assertThat(vector).hasSize(768));
    assertThat(
            jdbc.queryForObject(
                "select model from question where id = ?",
                String.class,
                UUID.fromString(questionId)))
        .isEqualTo(FakeChatModel.MODEL);
    assertThat(bank.approvedFor(UUID.fromString(topic))).isEmpty();

    UUID second = UUID.fromString(start(lesson, "WRITING", 2));
    awaitStatus(second, "DONE")
        .andExpect(jsonPath("$.createdCount").value(0))
        .andExpect(jsonPath("$.skippedDuplicates").value(2));
    teacher(get(JOBS).param("courseId", course))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].id").value(second.toString()));
    mvc.perform(get(JOBS + "/" + first).with(TestJwt.as(otherTeacher, Role.TEACHER)))
        .andExpect(status().isNotFound());
    teacher(post(QUESTIONS + "/" + questionId + "/approve"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("APPROVED"));
    assertThat(bank.approvedFor(UUID.fromString(topic))).hasSize(1);
    assertThat(bank.find(UUID.fromString(questionId)).orElseThrow().aiGenerated()).isTrue();
    teacher(post(QUESTIONS + "/" + questionId + "/reject"), "{\"reason\":\"Ambiguous\"}")
        .andExpect(status().isConflict());

    String draft =
        JsonPath.read(
            body(teacher(get(QUESTIONS).param("topicId", topic).param("status", "DRAFT"))),
            "$.content[0].id");
    teacher(post(QUESTIONS + "/" + draft + "/reject"), "{\"reason\":\"Ambiguous wording\"}")
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.rejectReason").value("Ambiguous wording"))
        .andExpect(jsonPath("$.status").value("REJECTED"));
    UUID third = UUID.fromString(start(lesson, "WRITING", 2));
    awaitStatus(third, "DONE")
        .andExpect(jsonPath("$.createdCount").value(1))
        .andExpect(jsonPath("$.skippedDuplicates").value(1));
    teacher(get(QUESTIONS).param("generationJobId", first.toString()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalElements").value(2));
    teacher(get(QUESTIONS).param("generationJobId", third.toString()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalElements").value(1))
        .andExpect(jsonPath("$.content[0].status").value("DRAFT"));
    mvc.perform(
            get(QUESTIONS)
                .param("generationJobId", first.toString())
                .with(TestJwt.as(otherTeacher, Role.TEACHER)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalElements").value(0));
    assertFinished(third, 1, false);
    assertFinished(first, 2, false);
    assertFinished(second, 0, false);
  }

  @Test
  void rejectsUnindexedAndHiddenLessonsAndCommitsNoDraftsOnFailure() throws Exception {
    String lesson = draftLesson();
    teacher(post(JOBS), jobRequest(lesson, "MCQ", 1)).andExpect(status().isConflict());
    mvc.perform(
            json(post(JOBS), jobRequest(lesson, "MCQ", 1))
                .with(TestJwt.as(otherTeacher, Role.TEACHER)))
        .andExpect(status().isNotFound());

    publish(lesson);
    model.failNext(new IllegalStateException("test provider details"));
    UUID failed = UUID.fromString(start(lesson, "MCQ", 1));
    awaitStatus(failed, "FAILED")
        .andExpect(
            jsonPath("$.error")
                .value("Question generation is temporarily unavailable. Start another job."));
    teacher(get(QUESTIONS).param("courseId", course))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalElements").value(0));
    assertFinished(failed, 0, true);
  }

  @Test
  void startupRecoveryFailsOnlyRunningJobsOlderThanTenMinutes() throws Exception {
    UUID lesson = UUID.fromString(draftLesson());
    UUID stale = insertRunningJob(lesson, "11 minutes");
    UUID recent = insertRunningJob(lesson, "9 minutes");

    runner.recover();

    awaitStatus(stale, "FAILED").andExpect(jsonPath("$.finishedAt").isString());
    teacher(get(JOBS + "/" + recent))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("RUNNING"));
    assertFinished(stale, 0, true);
    runner.recover();
    assertFinished(stale, 0, true);
  }

  @Test
  void createsEditsAndRetiresManualQuestionsAndProtectsTheTopic() throws Exception {
    var invalid = teacher(post(QUESTIONS), manualQuestion("Short"));
    invalid.andExpect(status().isBadRequest()).andExpect(jsonPath("$.fields.stem").exists());

    String stem = "Which part of a plant absorbs water from soil?";
    var created = teacher(post(QUESTIONS), manualQuestion(stem));
    String id =
        id(
            created
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("APPROVED"))
                .andExpect(jsonPath("$.source").value("MANUAL")));
    String before = vector(id);
    String newStem = "Where does a bean plant take up water after rainfall?";
    teacher(put(QUESTIONS + "/" + id), manualQuestion(newStem))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("APPROVED"))
        .andExpect(jsonPath("$.stem").value(newStem));
    assertThat(vector(id)).isNotEqualTo(before);
    mvc.perform(get(QUESTIONS + "/" + id).with(TestJwt.as("bank-student", Role.STUDENT)))
        .andExpect(status().isForbidden());
    mvc.perform(get(QUESTIONS + "/" + id).with(TestJwt.as(otherTeacher, Role.TEACHER)))
        .andExpect(status().isNotFound());
    teacher(delete("/api/topics/" + topic)).andExpect(status().isConflict());
    teacher(post(QUESTIONS + "/" + id + "/retire"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("RETIRED"));
    teacher(put(QUESTIONS + "/" + id), manualQuestion(stem)).andExpect(status().isConflict());
  }

  @Test
  void invalidManualEmbeddingsReturnServiceUnavailableAndLeaveQuestionsUnchanged()
      throws Exception {
    String stem = "Which part of a plant absorbs water from soil?";
    String id = id(teacher(post(QUESTIONS), manualQuestion(stem)).andExpect(status().isCreated()));
    String originalVector = vector(id);

    String invalidStem = "What helps a sapling draw water from dry soil?";
    doReturn(new float[] {1f}).when(embeddings).embed(invalidStem);

    teacher(post(QUESTIONS), manualQuestion(invalidStem))
        .andExpect(status().isServiceUnavailable())
        .andExpect(jsonPath("$.code").value("AI_UNAVAILABLE"));
    teacher(put(QUESTIONS + "/" + id), manualQuestion(invalidStem))
        .andExpect(status().isServiceUnavailable())
        .andExpect(jsonPath("$.code").value("AI_UNAVAILABLE"));
    teacher(get(QUESTIONS).param("courseId", course))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.totalElements").value(1))
        .andExpect(jsonPath("$.content[0].stem").value(stem));
    assertThat(vector(id)).isEqualTo(originalVector);
    assertThat(
            jdbc.queryForList(
                """
                select error from ai_call_log
                where feature = 'QUESTION_GEN' and outcome = 'INVALID_OUTPUT'
                  and user_id = (select teacher_id from course where id = ?)
                """,
                String.class,
                UUID.fromString(course)))
        .containsExactly("INVALID_OUTPUT", "INVALID_OUTPUT");
  }

  private String manualQuestion(String stem) {
    return """
    {"courseId":"%s","topicId":"%s","type":"MCQ","difficulty":2,"stem":"%s",
     "options":["A leaf","A stem","A root","A flower"],"correctOption":2}
    """
        .formatted(course, topic, stem);
  }

  private UUID insertRunningJob(UUID lesson, String age) {
    UUID id = UUID.randomUUID();
    jdbc.update(
        """
        insert into generation_job
          (id, requested_by, course_id, lesson_id, topic_id, type, difficulty, count, status,
           created_at, started_at)
        select ?, teacher_id, id, ?, ?, 'MCQ', 2, 1, 'RUNNING', now() - interval '20 minutes',
           now() - cast(? as interval)
        from course where id = ?
        """,
        id,
        lesson,
        UUID.fromString(topic),
        age,
        UUID.fromString(course));
    return id;
  }

  private String vector(String id) {
    return jdbc.queryForObject(
        "select stem_embedding::text from question where id = ?",
        String.class,
        UUID.fromString(id));
  }

  private String indexedLesson() throws Exception {
    String lesson = draftLesson();
    publish(lesson);
    return lesson;
  }

  private String draftLesson() throws Exception {
    return id(
        teacher(
                post("/api/courses/" + course + "/lessons"),
                """
                {"topicId":"%s","title":"Plant cells","bodyMarkdown":"Plant cells have cell walls. Plant cells use chloroplasts to make sugar. Plant cells store water in a vacuole."}
                """
                    .formatted(topic))
            .andExpect(status().isCreated()));
  }

  private void publish(String lesson) throws Exception {
    teacher(post("/api/lessons/" + lesson + "/submit")).andExpect(status().isOk());
    mvc.perform(
            post("/api/lessons/" + lesson + "/publish").with(TestJwt.as("bank-admin", Role.ADMIN)))
        .andExpect(status().isOk());
    await()
        .atMost(Duration.ofSeconds(10))
        .untilAsserted(() ->
            teacher(get("/api/lessons/" + lesson + "/index-status"))
                .andExpect(jsonPath("$.status").value("INDEXED")));
  }

  private String start(String lesson, String type, int count) throws Exception {
    return id(
        teacher(post(JOBS), jobRequest(lesson, type, count))
            .andExpect(status().isAccepted())
            .andExpect(jsonPath("$.status").value("PENDING")));
  }

  private String jobRequest(String lesson, String type, int count) {
    return """
    {"lessonId":"%s","topicId":"%s","type":"%s","difficulty":3,"count":%d}
    """
        .formatted(lesson, topic, type, count);
  }

  private ResultActions awaitStatus(UUID id, String expected) throws Exception {
    await()
        .atMost(Duration.ofSeconds(10))
        .untilAsserted(
            () -> teacher(get(JOBS + "/" + id)).andExpect(jsonPath("$.status").value(expected)));
    return teacher(get(JOBS + "/" + id));
  }

  private void assertFinished(UUID id, int created, boolean failed) {
    await()
        .atMost(Duration.ofSeconds(5))
        .untilAsserted(() ->
            assertThat(finishedJobs.events.stream().filter(event -> event.jobId().equals(id)))
                .singleElement()
                .satisfies(event -> {
                  assertThat(event.createdCount()).isEqualTo(created);
                  assertThat(event.failed()).isEqualTo(failed);
                }));
  }

  private ResultActions teacher(MockHttpServletRequestBuilder request) throws Exception {
    return mvc.perform(request.with(TestJwt.as(teacher, Role.TEACHER)));
  }

  private ResultActions teacher(MockHttpServletRequestBuilder request, String body)
      throws Exception {
    return teacher(json(request, body));
  }

  private static MockHttpServletRequestBuilder json(
      MockHttpServletRequestBuilder request, String body) {
    return request.contentType(MediaType.APPLICATION_JSON).content(body);
  }

  private static String id(ResultActions response) throws Exception {
    return JsonPath.read(body(response), "$.id");
  }

  private static String body(ResultActions response) throws Exception {
    return response.andReturn().getResponse().getContentAsString();
  }

  @TestConfiguration(proxyBeanMethods = false)
  static class EventConfig {
    @Bean
    FinishedJobs finishedJobs() {
      return new FinishedJobs();
    }
  }

  static class FinishedJobs {
    final Queue<QuestionsGenerated> events = new ConcurrentLinkedQueue<>();

    @TransactionalEventListener
    void finished(QuestionsGenerated event) {
      events.add(event);
    }
  }
}
