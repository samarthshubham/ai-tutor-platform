package io.github.samarthshubham.tutor.practice.service;

import static org.assertj.core.api.Assertions.*;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.jayway.jsonpath.JsonPath;
import io.github.samarthshubham.tutor.support.IntegrationTest;
import io.github.samarthshubham.tutor.support.TestJwt;
import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

abstract class GradingScenario extends IntegrationTest {
  @Autowired MockMvc mvc;
  @Autowired JdbcTemplate jdbc;
  String student = TestJwt.bearer("student-" + UUID.randomUUID(), "STUDENT");
  String teacher = TestJwt.bearer("teacher-" + UUID.randomUUID(), "TEACHER");
  String session, mcq, written, topic, studentId;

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

  void submitWritten() throws Exception {
    request(student, post(path(written) + "/submit"), "{\"answerText\":\"Leaves need light.\"}")
        .andExpect(status().isAccepted())
        .andExpect(jsonPath("$.status").value("GRADING"));
  }

  ResultActions awaitStatus(String expected) throws Exception {
    await()
        .atMost(Duration.ofSeconds(15))
        .untilAsserted(() ->
            request(student, get(path(written)), null)
                .andExpect(jsonPath("$.status").value(expected)));
    return request(student, get(path(written)), null);
  }

  static String path(String id) {
    return "/api/attempts/" + id;
  }

  ResultActions request(String token, MockHttpServletRequestBuilder builder, String body)
      throws Exception {
    if (body != null) builder.contentType(MediaType.APPLICATION_JSON).content(body);
    return mvc.perform(builder.header(HttpHeaders.AUTHORIZATION, token));
  }

  String field(ResultActions response, String path) throws Exception {
    return JsonPath.read(response.andReturn().getResponse().getContentAsString(), path);
  }
}
