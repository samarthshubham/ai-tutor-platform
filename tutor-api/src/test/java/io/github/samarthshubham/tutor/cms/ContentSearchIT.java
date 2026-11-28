package io.github.samarthshubham.tutor.cms;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import io.github.samarthshubham.tutor.ai.api.ContentChunk;
import io.github.samarthshubham.tutor.ai.api.ContentSearch;
import io.github.samarthshubham.tutor.ai.api.SearchQuery;
import io.github.samarthshubham.tutor.support.IntegrationTest;
import io.github.samarthshubham.tutor.support.TestJwt;
import java.time.Duration;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

class ContentSearchIT extends IntegrationTest {

  private static final String QUESTION = "green leaves";
  private final String teacher = TestJwt.bearer("search-teacher", "TEACHER");
  private final String admin = TestJwt.bearer("search-admin", "ADMIN");
  private final String student = TestJwt.bearer("search-student", "STUDENT");

  @Autowired MockMvc mvc;
  @Autowired JdbcTemplate jdbc;
  @Autowired ContentSearch search;

  @Test
  void ranksFiltersAndLimitsMatchesInsideVisibleCourses() throws Exception {
    UUID course = createCourse("Accessible biology");
    UUID otherCourse = createCourse("Other biology");
    UUID topic = createTopic(course);
    UUID otherTopic = createTopic(otherCourse);
    UUID exact = publish(course, topic, "Exact match", QUESTION);
    UUID related = publish(course, topic, "Related match", "green leaves absorb light");
    publish(course, topic, "Below threshold", "gravity pulls objects");
    UUID other = publish(otherCourse, otherTopic, "Identical but hidden", QUESTION);

    int before = loggedSearches();
    var unrestricted =
        search.search(new SearchQuery(QUESTION, Set.of(course, otherCourse), null, 5));
    assertThat(unrestricted)
        .extracting(ContentChunk::lessonId)
        .containsExactlyInAnyOrder(exact, related, other);
    assertThat(loggedSearches()).isEqualTo(before + 1);

    var scoped = search.search(new SearchQuery(QUESTION, Set.of(course), null, 5));
    assertThat(scoped).extracting(ContentChunk::lessonId).containsExactly(exact, related);
    assertThat(scoped.getFirst().score()).isGreaterThan(scoped.getLast().score());
    assertThat(scoped).allSatisfy(chunk -> assertThat(chunk.score()).isGreaterThanOrEqualTo(0.5));

    before = loggedSearches();
    request(student, "/api/content-search", searchBody(course, null, 1))
        .andExpect(status().isNotFound());
    assertThat(loggedSearches()).isEqualTo(before);

    UUID studentId =
        id(
            mvc.perform(get("/api/me").header(HttpHeaders.AUTHORIZATION, student))
                .andExpect(status().isOk()));
    request(
            teacher,
            "/api/courses/" + course + "/enrollments",
            "{\"studentId\":\"%s\"}".formatted(studentId))
        .andExpect(status().isCreated());
    request(student, "/api/content-search", searchBody(course, null, 1))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.length()").value(1))
        .andExpect(jsonPath("$[0].lessonId").value(exact.toString()));
    assertThat(loggedSearches()).isEqualTo(before + 1);

    request(student, "/api/content-search", searchBody(course, related, 5))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.length()").value(1))
        .andExpect(jsonPath("$[0].lessonId").value(related.toString()));
    request(student, "/api/content-search", searchBody(course, other, 5))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.length()").value(0));
    request(student, "/api/content-search", searchBody(otherCourse, null, 5))
        .andExpect(status().isNotFound());
    assertThat(loggedSearches()).isEqualTo(before + 3);
  }

  private UUID createCourse(String title) throws Exception {
    return id(
        request(
                teacher,
                "/api/courses",
                "{\"title\":\"%s\",\"subject\":\"Science\",\"gradeLevel\":8}".formatted(title))
            .andExpect(status().isCreated()));
  }

  private UUID createTopic(UUID course) throws Exception {
    return id(
        request(teacher, "/api/courses/" + course + "/topics", "{\"name\":\"Plants\"}")
            .andExpect(status().isCreated()));
  }

  private UUID publish(UUID course, UUID topic, String title, String text) throws Exception {
    UUID lesson =
        id(
            request(
                    teacher,
                    "/api/courses/" + course + "/lessons",
                    "{\"title\":\"%s\",\"topicId\":\"%s\",\"bodyMarkdown\":\"%s\"}"
                        .formatted(title, topic, text))
                .andExpect(status().isCreated()));
    String path = "/api/lessons/" + lesson;
    request(teacher, path + "/submit", null).andExpect(status().isOk());
    request(admin, path + "/publish", null).andExpect(status().isOk());
    await()
        .atMost(Duration.ofSeconds(10))
        .untilAsserted(() ->
            mvc.perform(get(path + "/index-status").header(HttpHeaders.AUTHORIZATION, teacher))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("INDEXED")));
    return lesson;
  }

  private int loggedSearches() {
    return jdbc.queryForObject(
        "select count(*) from ai_call_log where feature = 'SEARCH'", Integer.class);
  }

  private ResultActions request(String token, String path, String body) throws Exception {
    var request = post(path).header(HttpHeaders.AUTHORIZATION, token);
    if (body != null) {
      request.contentType(MediaType.APPLICATION_JSON).content(body);
    }
    return mvc.perform(request);
  }

  private static String searchBody(UUID course, UUID lesson, int topK) {
    String lessonId = lesson == null ? "null" : "\"" + lesson + "\"";
    return "{\"courseId\":\"%s\",\"query\":\"%s\",\"lessonId\":%s,\"topK\":%d}"
        .formatted(course, QUESTION, lessonId, topK);
  }

  private static UUID id(ResultActions result) throws Exception {
    String value = JsonPath.read(result.andReturn().getResponse().getContentAsString(), "$.id");
    return UUID.fromString(value);
  }
}
