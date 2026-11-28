package io.github.samarthshubham.tutor.cms;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import io.github.samarthshubham.tutor.ai.fake.FakeEmbeddingModel;
import io.github.samarthshubham.tutor.support.IntegrationTest;
import io.github.samarthshubham.tutor.support.TestJwt;
import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionSynchronizationManager;

class LessonIndexingIT extends IntegrationTest {

  @Autowired MockMvc mvc;
  @Autowired JdbcTemplate jdbc;

  @Autowired
  @Qualifier("lessonIndexExecutor")
  ThreadPoolTaskExecutor executor;

  @MockitoSpyBean FakeEmbeddingModel embeddings;

  private String teacher;
  private String otherTeacher;
  private String admin;
  private String course;
  private String topic;

  @BeforeEach
  void prepareCourse() throws Exception {
    String suffix = UUID.randomUUID().toString();
    teacher = TestJwt.bearer("index-teacher-" + suffix, "TEACHER");
    otherTeacher = TestJwt.bearer("index-other-" + suffix, "TEACHER");
    admin = TestJwt.bearer("index-admin-" + suffix, "ADMIN");
    course =
        id(
            as(
                    teacher,
                    post("/api/courses"),
                    """
                    {"title":"Biology","subject":"Science","gradeLevel":8}
                    """)
                .andExpect(status().isCreated()));
    topic =
        id(
            as(
                    teacher,
                    post("/api/courses/" + course + "/topics"),
                    """
                    {"name":"Plants"}
                    """)
                .andExpect(status().isCreated()));
  }

  @Test
  @Timeout(25)
  void publishesWithoutWaitingForTheEmbeddingAndStoresOnlyLatestChunksUntilArchive()
      throws Exception {
    CountDownLatch embeddingStarted = new CountDownLatch(1);
    CountDownLatch finishEmbedding = new CountDownLatch(1);
    doAnswer(
            call -> {
              assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
              embeddingStarted.countDown();
              assertThat(finishEmbedding.await(10, TimeUnit.SECONDS)).isTrue();
              return call.callRealMethod();
            })
        .doCallRealMethod()
        .when(embeddings)
        .call(any());
    int logged = callCount();
    String lesson = createLesson();

    try {
      publish(lesson);
      assertThat(embeddingStarted.await(5, TimeUnit.SECONDS)).isTrue();
      readStatus(teacher, lesson)
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.status").value("INDEXING"));
      assertThat(chunkCount(lesson)).isZero();
    } finally {
      finishEmbedding.countDown();
    }

    awaitStatus(lesson, "INDEXED", 1);
    assertThat(callCount()).isEqualTo(logged + 1);
    assertThat(
            jdbc.queryForMap(
                """
                select metadata ->> 'lessonVersion' as version, metadata ->> 'lessonTitle' as title,
                  metadata ->> 'courseId' as course, metadata ->> 'topicId' as topic,
                  metadata ->> 'chunkIndex' as index, content, vector_dims(embedding) as dimensions
                from vector_store where metadata ->> 'lessonId' = ?
                """,
                lesson))
        .containsEntry("version", "1")
        .containsEntry("title", "Plants")
        .containsEntry("course", course)
        .containsEntry("topic", topic)
        .containsEntry("index", "0")
        .containsEntry("content", "# Leaves\nPlants use light.")
        .containsEntry("dimensions", 768);

    action(teacher, lesson, "revise").andExpect(status().isOk());
    as(teacher, put(path(lesson)), draft("Revised plants", "Roots absorb water."))
        .andExpect(status().isOk());
    publish(lesson);
    awaitStatus(lesson, "INDEXED", 2);
    assertThat(callCount()).isEqualTo(logged + 2);
    assertThat(
            jdbc.queryForList(
                """
                select metadata ->> 'lessonVersion' from vector_store where metadata ->> 'lessonId' = ?
                """,
                String.class,
                lesson))
        .containsExactly("2");

    action(admin, lesson, "archive").andExpect(status().isOk());
    await()
        .atMost(Duration.ofSeconds(10))
        .untilAsserted(() -> {
          assertThat(chunkCount(lesson)).isZero();
          assertThat(
                  jdbc.queryForObject(
                      "select count(*) from lesson_index where lesson_id = ?",
                      Integer.class,
                      UUID.fromString(lesson)))
              .isZero();
        });
    action(admin, lesson, "reindex").andExpect(status().isConflict());
  }

  @Test
  void reportsFailureAndRecoversThePublishedLessonOnRetry() throws Exception {
    doThrow(new IllegalStateException("provider failure"))
        .doCallRealMethod()
        .when(embeddings)
        .call(any());
    String lesson = createLesson();

    readStatus(teacher, lesson)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("NOT_INDEXED"));
    action(teacher, lesson, "reindex").andExpect(status().isConflict());
    readStatus(otherTeacher, lesson).andExpect(status().isNotFound());
    action(otherTeacher, lesson, "reindex").andExpect(status().isNotFound());

    publish(lesson);
    awaitStatus(lesson, "FAILED", 1);
    readStatus(teacher, lesson).andExpect(jsonPath("$.error").isNotEmpty());
    assertThat(
            jdbc.queryForObject(
                """
                select error from ai_call_log where feature = 'INDEXING' and outcome = 'ERROR'
                order by created_at desc limit 1
                """,
                String.class))
        .isEqualTo("ERROR");
    as(teacher, get(path(lesson)), null).andExpect(jsonPath("$.status").value("PUBLISHED"));
    assertThat(chunkCount(lesson)).isZero();
    jdbc.update("delete from lesson_index where lesson_id = ?", UUID.fromString(lesson));
    readStatus(teacher, lesson)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("NOT_INDEXED"))
        .andExpect(jsonPath("$.version").value(1));

    action(teacher, lesson, "reindex").andExpect(status().isAccepted());
    awaitStatus(lesson, "INDEXED", 1);
    assertThat(chunkCount(lesson)).isEqualTo(1);
    readStatus(teacher, lesson)
        .andExpect(jsonPath("$.chunkCount").value(1))
        .andExpect(jsonPath("$.indexedAt").isNotEmpty());
  }

  @Test
  @Timeout(25)
  void deduplicatesPendingVersionsAndRecoversFromQueueSaturation() throws Exception {
    String archived = createLesson();
    publish(archived);
    awaitStatus(archived, "INDEXED", 1);
    String active = createLesson();
    String rejected = createLesson();
    int logged = callCount();

    CountDownLatch embeddingStarted = new CountDownLatch(1);
    CountDownLatch releaseWorker = new CountDownLatch(1);
    doAnswer(
            call -> {
              embeddingStarted.countDown();
              assertThat(releaseWorker.await(10, TimeUnit.SECONDS)).isTrue();
              return call.callRealMethod();
            })
        .doCallRealMethod()
        .when(embeddings)
        .call(any());

    try {
      publish(active);
      assertThat(embeddingStarted.await(5, TimeUnit.SECONDS)).isTrue();
      for (int i = 0; i < 3; i++) {
        action(teacher, active, "reindex").andExpect(status().isAccepted());
      }
      assertThat(executor.getThreadPoolExecutor().getQueue()).isEmpty();

      int capacity = executor.getThreadPoolExecutor().getQueue().remainingCapacity();
      for (int i = 0; i < capacity; i++) {
        executor.execute(() -> {});
      }
      publish(rejected);
      readStatus(teacher, rejected)
          .andExpect(jsonPath("$.status").value("FAILED"))
          .andExpect(jsonPath("$.version").value(1))
          .andExpect(jsonPath("$.error").value("Indexing is busy. Retry later."));
      action(teacher, rejected, "reindex").andExpect(status().isAccepted());
      action(admin, archived, "archive").andExpect(status().isOk());
      assertThat(chunkCount(archived)).isEqualTo(1);
    } finally {
      releaseWorker.countDown();
    }

    awaitStatus(active, "INDEXED", 1);
    await()
        .atMost(Duration.ofSeconds(10))
        .untilAsserted(() -> {
          assertThat(executor.getThreadPoolExecutor().getQueue()).isEmpty();
          assertThat(chunkCount(archived)).isZero();
          assertThat(
                  jdbc.queryForObject(
                      "select count(*) from lesson_index where lesson_id = ?",
                      Integer.class,
                      UUID.fromString(archived)))
              .isZero();
        });
    assertThat(callCount()).isEqualTo(logged + 1);

    action(teacher, rejected, "reindex").andExpect(status().isAccepted());
    awaitStatus(rejected, "INDEXED", 1);
    assertThat(chunkCount(rejected)).isEqualTo(1);
    assertThat(callCount()).isEqualTo(logged + 2);
  }

  private String createLesson() throws Exception {
    return id(
        as(
                teacher,
                post("/api/courses/" + course + "/lessons"),
                draft("Plants", "# Leaves\\nPlants use light."))
            .andExpect(status().isCreated()));
  }

  private String draft(String title, String markdown) {
    return """
    {"title":"%s","topicId":"%s","bodyMarkdown":"%s"}
    """
        .formatted(title, topic, markdown);
  }

  private int callCount() {
    return jdbc.queryForObject(
        "select count(*) from ai_call_log where feature = 'INDEXING'", Integer.class);
  }

  private int chunkCount(String lesson) {
    return jdbc.queryForObject(
        "select count(*) from vector_store where metadata ->> 'lessonId' = ?",
        Integer.class,
        lesson);
  }

  private void publish(String lesson) throws Exception {
    action(teacher, lesson, "submit").andExpect(status().isOk());
    action(admin, lesson, "publish").andExpect(status().isOk());
  }

  private void awaitStatus(String lesson, String expected, int version) {
    await()
        .atMost(Duration.ofSeconds(10))
        .untilAsserted(() ->
            readStatus(teacher, lesson)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value(expected))
                .andExpect(jsonPath("$.version").value(version)));
  }

  private ResultActions readStatus(String bearer, String lesson) throws Exception {
    return as(bearer, get(path(lesson) + "/index-status"), null);
  }

  private ResultActions action(String bearer, String lesson, String action) throws Exception {
    return as(bearer, post(path(lesson) + "/" + action), null);
  }

  private ResultActions as(String bearer, MockHttpServletRequestBuilder request, String body)
      throws Exception {
    request.header(HttpHeaders.AUTHORIZATION, bearer);
    if (body != null) {
      request.contentType(MediaType.APPLICATION_JSON).content(body);
    }
    return mvc.perform(request);
  }

  private static String id(ResultActions result) throws Exception {
    return JsonPath.read(result.andReturn().getResponse().getContentAsString(), "$.id");
  }

  private static String path(String lesson) {
    return "/api/lessons/" + lesson;
  }
}
