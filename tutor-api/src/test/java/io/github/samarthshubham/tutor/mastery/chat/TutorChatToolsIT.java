package io.github.samarthshubham.tutor.mastery.chat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import io.github.samarthshubham.tutor.ai.fake.FakeChatModel;
import io.github.samarthshubham.tutor.support.IntegrationTest;
import io.github.samarthshubham.tutor.support.TestJwt;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.messages.AssistantMessage.ToolCall;
import org.springframework.ai.chat.messages.ToolResponseMessage;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import reactor.core.publisher.Flux;

class TutorChatToolsIT extends IntegrationTest {
  private static final String CONVERSATIONS = "/api/chat/conversations";
  private static final String QUERY = "chlorophyll absorbs light";

  @Autowired MockMvc mvc;
  @Autowired JdbcTemplate jdbc;
  @Autowired FakeChatModel model;
  private final UUID suffix = UUID.randomUUID();
  private final String admin = TestJwt.bearer("chat-tools-admin-" + suffix, "ADMIN");
  private final String teacher = TestJwt.bearer("chat-tools-teacher-" + suffix, "TEACHER");

  @Test
  void streamsOnlyCourseSourcesAndKeepsTwoStudentsProgressSeparate() throws Exception {
    String course = createCourse("Plant science");
    String anotherCourse = createCourse("Other plant science");
    String topic = createTopic(course, "Leaf anatomy");
    String privateTopic = createTopic(course, "Stem anatomy");
    String hiddenTopic = createTopic(anotherCourse, "Chlorophyll");
    String lesson = publish(course, topic, "Inside a leaf");
    String hiddenLesson = publish(anotherCourse, hiddenTopic, "Other course leaf notes");

    String student = TestJwt.bearer("chat-tools-first-" + suffix, "STUDENT");
    String other = TestJwt.bearer("chat-tools-second-" + suffix, "STUDENT");
    UUID studentId = enroll(student, course);
    enroll(other, course);
    gradeAttempt(
        student,
        course,
        topic,
        "Where are guard cells found?",
        "[\"Leaves\",\"Roots\",\"Flowers\",\"Seeds\"]");
    gradeAttempt(
        other,
        course,
        privateTopic,
        "Which tissue transports water?",
        "[\"Xylem\",\"Phloem\",\"Epidermis\",\"Cortex\"]");

    var chat = create(student, CONVERSATIONS, "{\"courseId\":\"%s\"}".formatted(course));
    assertThat(reply(student, chat))
        .contains("event:token", "event:done", lesson, "Inside a leaf")
        .doesNotContain("event:error", hiddenLesson, "Other course leaf notes");
    assertThat(toolResults())
        .satisfiesExactly(
            result -> assertThat(result).contains("<lesson_content>" + QUERY + "</lesson_content>"),
            result -> assertThat(result).contains("Leaf anatomy").doesNotContain("Stem anatomy"),
            result ->
                assertThat(result)
                    .contains("Where are guard cells found?", "0.0")
                    .doesNotContain("Which tissue transports water?"));
    assertThat(
            jdbc.queryForList(
                "select outcome, prompt_version from ai_call_log where feature = 'CHAT' and user_id = ?",
                studentId))
        .singleElement()
        .satisfies(row -> {
          assertThat(row)
              .containsEntry("outcome", "OK")
              .containsEntry("prompt_version", "tutor-chat.v3");
        });

    call(other, CONVERSATIONS + "/" + chat + "/messages").andExpect(status().isNotFound());
    var otherChat = create(other, CONVERSATIONS, "{\"courseId\":\"%s\"}".formatted(course));
    assertThat(reply(other, otherChat)).contains("event:done", lesson);
    assertThat(toolResults().get(1)).contains("Stem anatomy").doesNotContain("Leaf anatomy");
    assertThat(toolResults().getLast())
        .contains("Which tissue transports water?", "0.0")
        .doesNotContain("Where are guard cells found?");
  }

  private String reply(String student, String chat) throws Exception {
    model.enqueueToolCalls(
        new ToolCall(
            "search", "function", "searchCourseContent", "{\"query\":\"%s\"}".formatted(QUERY)),
        new ToolCall("topics", "function", "getMyWeakTopics", "{}"),
        new ToolCall("attempts", "function", "getMyRecentAttempts", "{}"));
    model.enqueueStream(Flux.just("Review your course notes."));
    var pending =
        mvc.perform(
                post(CONVERSATIONS + "/" + chat + "/messages")
                    .header(HttpHeaders.AUTHORIZATION, student)
                    .accept(MediaType.TEXT_EVENT_STREAM)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"text\":\"What should I revise?\"}"))
            .andExpect(request().asyncStarted())
            .andReturn();
    pending.getAsyncResult(5000);
    var stream = mvc.perform(asyncDispatch(pending)).andReturn();
    if (stream.getRequest().isAsyncStarted()) {
      stream.getAsyncResult(5000);
      stream = mvc.perform(asyncDispatch(stream)).andExpect(status().isOk()).andReturn();
    }
    assertThat(stream.getResponse().getStatus()).isEqualTo(200);
    return stream.getResponse().getContentAsString();
  }

  private List<String> toolResults() {
    return model.lastStreamMessages().stream()
        .filter(ToolResponseMessage.class::isInstance)
        .map(ToolResponseMessage.class::cast)
        .flatMap(message -> message.getResponses().stream())
        .map(ToolResponseMessage.ToolResponse::responseData)
        .toList();
  }

  private String createCourse(String title) throws Exception {
    return create(
        teacher,
        "/api/courses",
        "{\"title\":\"%s\",\"subject\":\"Science\",\"gradeLevel\":8}".formatted(title));
  }

  private String createTopic(String course, String name) throws Exception {
    return create(
        teacher, "/api/courses/" + course + "/topics", "{\"name\":\"%s\"}".formatted(name));
  }

  private String publish(String course, String topic, String title) throws Exception {
    String lesson =
        create(
            teacher,
            "/api/courses/" + course + "/lessons",
            "{\"topicId\":\"%s\",\"title\":\"%s\",\"bodyMarkdown\":\"%s\"}"
                .formatted(topic, title, QUERY));
    String path = "/api/lessons/" + lesson;
    send(teacher, path + "/submit", "").andExpect(status().isOk());
    send(admin, path + "/publish", "").andExpect(status().isOk());
    await()
        .atMost(Duration.ofSeconds(10))
        .untilAsserted(() ->
            call(teacher, path + "/index-status").andExpect(jsonPath("$.status").value("INDEXED")));
    return lesson;
  }

  private UUID enroll(String student, String course) throws Exception {
    String id = id(call(student, "/api/me").andExpect(status().isOk()));
    send(teacher, "/api/courses/" + course + "/enrollments", "{\"studentId\":\"%s\"}".formatted(id))
        .andExpect(status().isCreated());
    return UUID.fromString(id);
  }

  private void gradeAttempt(
      String student, String course, String topic, String stem, String options) throws Exception {
    create(
        teacher,
        "/api/questions",
        """
        {"type":"MCQ","courseId":"%s","topicId":"%s","difficulty":1,
          "stem":"%s","options":%s,"correctOption":0}
        """
            .formatted(course, topic, stem, options));
    var session =
        send(
                student,
                "/api/practice-sessions",
                """
                {"mode":"SELF","courseId":"%s","topicId":"%s","questionCount":1}
                """
                    .formatted(course, topic))
            .andExpect(status().isCreated());
    String attempt =
        JsonPath.read(
            session.andReturn().getResponse().getContentAsString(), "$.items[0].attempt.id");
    String path = "/api/attempts/" + attempt;
    send(student, path + "/submit", "{\"selectedOption\":1}").andExpect(status().isAccepted());
    await()
        .atMost(Duration.ofSeconds(10))
        .untilAsserted(() ->
            assertThat(
                    jdbc.queryForObject(
                        "select count(*) from topic_mastery where last_attempt_id = ?",
                        Integer.class,
                        UUID.fromString(attempt)))
                .isEqualTo(1));
  }

  private String create(String bearer, String path, String body) throws Exception {
    return id(send(bearer, path, body).andExpect(status().isCreated()));
  }

  private ResultActions call(String bearer, String path) throws Exception {
    return mvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, bearer));
  }

  private ResultActions send(String bearer, String path, String body) throws Exception {
    return mvc.perform(
        post(path)
            .header(HttpHeaders.AUTHORIZATION, bearer)
            .contentType(MediaType.APPLICATION_JSON)
            .content(body));
  }

  private static String id(ResultActions result) throws Exception {
    return JsonPath.read(result.andReturn().getResponse().getContentAsString(), "$.id");
  }
}
