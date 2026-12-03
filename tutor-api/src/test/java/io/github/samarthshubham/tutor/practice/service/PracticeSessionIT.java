package io.github.samarthshubham.tutor.practice.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import io.github.samarthshubham.tutor.practice.api.PracticeAssigned;
import io.github.samarthshubham.tutor.practice.api.PracticeQuery;
import io.github.samarthshubham.tutor.support.IntegrationTest;
import io.github.samarthshubham.tutor.support.TestJwt;
import jakarta.persistence.EntityManagerFactory;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.event.ApplicationEvents;
import org.springframework.test.context.event.RecordApplicationEvents;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

@RecordApplicationEvents
class PracticeSessionIT extends IntegrationTest {

  private static final String SESSIONS = "/api/practice-sessions";
  private static final String ASSIGNMENTS = "/api/practice-assignments";
  private static final String DRAFT = "The leaf stored starch after the morning light.";

  @Autowired MockMvc mvc;
  @Autowired JdbcTemplate jdbc;
  @Autowired PracticeQuery practice;
  @Autowired ApplicationEvents events;
  @Autowired EntityManagerFactory entityManagerFactory;

  private String teacher;
  private String otherTeacher;
  private String tutor;
  private String parent;
  private String student;
  private String otherStudent;
  private String course;
  private String topic;
  private String studentId;
  private String otherStudentId;
  private String tutorId;

  @BeforeEach
  void prepareCourse() throws Exception {
    String suffix = UUID.randomUUID().toString();
    String admin = TestJwt.bearer("admin-" + suffix, "ADMIN");
    teacher = TestJwt.bearer("teacher-" + suffix, "TEACHER");
    otherTeacher = TestJwt.bearer("teacher2-" + suffix, "TEACHER");
    tutor = TestJwt.bearer("tutor-" + suffix, "TUTOR");
    parent = TestJwt.bearer("parent-" + suffix, "PARENT");
    student = TestJwt.bearer("student-" + suffix, "STUDENT");
    otherStudent = TestJwt.bearer("student2-" + suffix, "STUDENT");
    studentId = signIn(student);
    otherStudentId = signIn(otherStudent);
    tutorId = signIn(tutor);
    String parentId = signIn(parent);
    course = course(teacher);
    topic = topic(teacher, course);
    enroll(studentId);
    request(
            admin,
            post("/api/tutor-assignments"),
            """
            {"tutorId":"%s","studentId":"%s"}
            """
                .formatted(tutorId, studentId))
        .andExpect(status().isCreated());
    request(
            admin,
            post("/api/guardian-links"),
            """
            {"parentId":"%s","studentId":"%s"}
            """
                .formatted(parentId, studentId))
        .andExpect(status().isCreated());
  }

  @Test
  void startsWithFreshApprovedQuestionsBeforeReusingTheOldestAttempted() throws Exception {
    String old = question("Which structure anchors this plant?", 1, true);
    String next = question("Which structure gathers light?", 4, true);
    question("Which structure holds the seed?", 1, false);

    start(student, 1)
        .andExpect(jsonPath("$.items.length()").value(1))
        .andExpect(jsonPath("$.items[0].position").value(1))
        .andExpect(jsonPath("$.items[0].question.id").value(old))
        .andExpect(jsonPath("$.items[0].attempt.status").value("DRAFT"));
    start(student, 2)
        .andExpect(jsonPath("$.items.length()").value(1))
        .andExpect(jsonPath("$.items[0].question.id").value(next));
    start(student, 2)
        .andExpect(jsonPath("$.items[0].question.id").value(old))
        .andExpect(jsonPath("$.items[1].question.id").value(next));
  }

  @Test
  void rejectsEmptyTopicsUnenrolledStudentsAndExplicitAdaptiveTopic() throws Exception {
    request(student, post(SESSIONS), startBody(1, "SELF")).andExpect(status().isConflict());
    request(otherStudent, post(SESSIONS), startBody(1, "SELF")).andExpect(status().isNotFound());
    request(student, post(SESSIONS), startBody(1, "ADAPTIVE"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.fields.topicId").exists());
  }

  @Test
  void onlyEligibleQuestionsCanBeAssignedInRequestOrder() throws Exception {
    enroll(otherStudentId);
    String first = question("Which structure produces seeds?", 1, true);
    String second = question("Which structure stores water?", 5, true);
    String retired = question("Which structure makes sugars?", 2, false);
    String foreignCourse = course(otherTeacher);
    String foreignTopic = topic(otherTeacher, foreignCourse);
    String foreign =
        question(otherTeacher, foreignCourse, foreignTopic, "Which cell makes a spore?", 1, true);

    var assigned =
        assign(tutor, studentId, List.of(second, first))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.mode").value("ASSIGNED"))
            .andExpect(jsonPath("$.assignedBy").value(tutorId))
            .andExpect(jsonPath("$.items[0].question.id").value(second))
            .andExpect(jsonPath("$.items[1].question.id").value(first));
    assertThat(events.stream(PracticeAssigned.class))
        .containsExactly(
            new PracticeAssigned(
                UUID.fromString(read(assigned, "$.id")),
                UUID.fromString(studentId),
                UUID.fromString(tutorId),
                UUID.fromString(course)));
    assign(tutor, otherStudentId, List.of(first)).andExpect(status().isNotFound());
    assign(tutor, studentId, List.of(retired)).andExpect(status().isBadRequest());
    assign(tutor, studentId, List.of(foreign)).andExpect(status().isBadRequest());
    assign(tutor, studentId, List.of(first, first)).andExpect(status().isBadRequest());
    assertThat(events.stream(PracticeAssigned.class).count()).isEqualTo(1);
  }

  @Test
  void draftRoundTripAndSessionViewsEnforceOwnershipAndAnswerVisibility() throws Exception {
    String mcq = question("Which part absorbs water?", 1, true);
    String writing =
        read(
            request(
                    teacher,
                    post("/api/questions"),
                    """
                    {"courseId":"%s","topicId":"%s","type":"WRITING","difficulty":2,
                     "stem":"Explain why a plant needs light.","referenceAnswer":"Light supplies energy for photosynthesis.",
                     "rubric":[{"criterion":"Connects light to energy","maxPoints":2}]}
                    """
                        .formatted(course, topic))
                .andExpect(status().isCreated()),
            "$.id");
    var started = start(student, 2);
    String session = read(started, "$.id");
    String attempt = read(started, "$.items[1].attempt.id");

    request(otherStudent, get(SESSIONS + "/" + session)).andExpect(status().isNotFound());
    request(otherTeacher, get(SESSIONS + "/" + session)).andExpect(status().isNotFound());
    save(otherStudent, attempt, "Other student").andExpect(status().isNotFound());
    var saved = save(student, attempt, DRAFT).andExpect(status().isOk());
    String savedAt = read(saved, "$.draftSavedAt");
    save(student, attempt, "a".repeat(10_001)).andExpect(status().isBadRequest());

    for (String viewer : List.of(student, parent)) {
      request(viewer, get(SESSIONS + "/" + session))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.items[0].question.id").value(mcq))
          .andExpect(jsonPath("$.items[0].question.correctOption").doesNotHaveJsonPath())
          .andExpect(jsonPath("$.items[1].question.id").value(writing))
          .andExpect(jsonPath("$.items[1].question.referenceAnswer").doesNotHaveJsonPath())
          .andExpect(jsonPath("$.items[1].question.rubric").doesNotHaveJsonPath())
          .andExpect(jsonPath("$.items[1].attempt.draftText").value(DRAFT))
          .andExpect(jsonPath("$.items[1].attempt.draftSavedAt").value(savedAt))
          .andExpect(jsonPath("$.items[1].attempt.grade").hasJsonPath());
    }
    request(tutor, get(SESSIONS + "/" + session))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items[0].question.correctOption").value(1))
        .andExpect(jsonPath("$.items[1].question.referenceAnswer").isString())
        .andExpect(jsonPath("$.items[1].question.rubric[0].maxPoints").value(2));
    request(parent, get(SESSIONS).param("studentId", studentId).param("status", "IN_PROGRESS"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.content[0].id").value(session));
    request(parent, get(SESSIONS).param("studentId", otherStudentId))
        .andExpect(status().isNotFound());

    jdbc.update("update attempt set status = 'GRADING' where id = ?", UUID.fromString(attempt));
    save(student, attempt, "Too late").andExpect(status().isConflict());
    assertThat(practice.openQuestionStems(UUID.fromString(studentId), UUID.fromString(course)))
        .containsExactly("Which part absorbs water?");
    jdbc.update(
        "update practice_session set status = 'SUBMITTED' where id = ?", UUID.fromString(session));
    assertThat(practice.openQuestionStems(UUID.fromString(studentId), UUID.fromString(course)))
        .isEmpty();
  }

  @Test
  void oneAndTenItemReadsUseTheSameNumberOfStatements() throws Exception {
    for (int index = 1; index <= 11; index++) {
      question("Which plant part is numbered " + index + "?", 1, true);
    }
    String single = read(start(student, 1), "$.id");
    String ten = read(start(student, 10), "$.id");
    Statistics statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
    statistics.setStatisticsEnabled(true);
    try {
      long oneItem = readStatements(statistics, single, 1);
      long tenItems = readStatements(statistics, ten, 10);
      assertThat(tenItems).isEqualTo(oneItem).isLessThanOrEqualTo(6);
    } finally {
      statistics.setStatisticsEnabled(false);
    }
  }

  private long readStatements(Statistics statistics, String session, int itemCount)
      throws Exception {
    statistics.clear();
    request(student, get(SESSIONS + "/" + session))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.items.length()").value(itemCount));
    return statistics.getPrepareStatementCount();
  }

  private String course(String owner) throws Exception {
    return read(
        request(
                owner,
                post("/api/courses"),
                """
                {"title":"Science","subject":"Biology","gradeLevel":8}
                """)
            .andExpect(status().isCreated()),
        "$.id");
  }

  private String topic(String owner, String courseId) throws Exception {
    return read(
        request(owner, post("/api/courses/" + courseId + "/topics"), "{\"name\":\"Plant cells\"}")
            .andExpect(status().isCreated()),
        "$.id");
  }

  private void enroll(String id) throws Exception {
    request(
            teacher,
            post("/api/courses/" + course + "/enrollments"),
            "{\"studentId\":\"%s\"}".formatted(id))
        .andExpect(status().isCreated());
  }

  private String question(String stem, int difficulty, boolean approved) throws Exception {
    return question(teacher, course, topic, stem, difficulty, approved);
  }

  private String question(
      String owner, String courseId, String topicId, String stem, int difficulty, boolean approved)
      throws Exception {
    String id =
        read(
            request(
                    owner,
                    post("/api/questions"),
                    """
                    {"courseId":"%s","topicId":"%s","type":"MCQ","difficulty":%d,"stem":"%s",
                     "options":["Flower","Root","Fruit","Leaf"],"correctOption":1}
                    """
                        .formatted(courseId, topicId, difficulty, stem))
                .andExpect(status().isCreated()),
            "$.id");
    if (!approved) {
      request(owner, post("/api/questions/" + id + "/retire")).andExpect(status().isOk());
    }
    return id;
  }

  private ResultActions start(String token, int count) throws Exception {
    return request(token, post(SESSIONS), startBody(count, "SELF")).andExpect(status().isCreated());
  }

  private String startBody(int count, String mode) {
    return """
    {"courseId":"%s","mode":"%s","topicId":"%s","questionCount":%d}
    """
        .formatted(course, mode, topic, count);
  }

  private ResultActions assign(String token, String student, List<String> ids) throws Exception {
    String questions = ids.stream().map(id -> "\"" + id + "\"").collect(Collectors.joining(","));
    return request(
        token,
        post(ASSIGNMENTS),
        """
        {"studentId":"%s","courseId":"%s","title":"Review","questionIds":[%s]}
        """
            .formatted(student, course, questions));
  }

  private ResultActions save(String token, String attempt, String text) throws Exception {
    return request(
        token,
        put("/api/attempts/" + attempt + "/draft"),
        "{\"draftText\":\"%s\"}".formatted(text));
  }

  private String signIn(String token) throws Exception {
    return read(request(token, get("/api/me")).andExpect(status().isOk()), "$.id");
  }

  private ResultActions request(String token, MockHttpServletRequestBuilder request)
      throws Exception {
    return mvc.perform(request.header(HttpHeaders.AUTHORIZATION, token));
  }

  private ResultActions request(String token, MockHttpServletRequestBuilder request, String body)
      throws Exception {
    return request(token, request.contentType(MediaType.APPLICATION_JSON).content(body));
  }

  private static String read(ResultActions response, String path) throws Exception {
    return JsonPath.read(response.andReturn().getResponse().getContentAsString(), path);
  }
}
