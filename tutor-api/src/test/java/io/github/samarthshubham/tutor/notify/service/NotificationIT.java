package io.github.samarthshubham.tutor.notify.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import io.github.samarthshubham.tutor.cms.api.LessonPublished;
import io.github.samarthshubham.tutor.practice.api.QuestionsGenerated;
import io.github.samarthshubham.tutor.support.IntegrationTest;
import io.github.samarthshubham.tutor.support.TestJwt;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

class NotificationIT extends IntegrationTest {
  private static final String INBOX = "/api/notifications";
  private static final String COURSE_TITLE = "Plant Adaptations Workshop";
  private static final String TOPIC_NAME = "Leaf structures";

  @Autowired MockMvc mvc;
  @Autowired ApplicationEventPublisher events;
  @Autowired TransactionTemplate transactions;

  @Autowired
  @Qualifier("notificationExecutor")
  ThreadPoolTaskExecutor executor;

  @MockitoSpyBean RecipientResolver recipients;

  private final Account admin = new Account("ADMIN");
  private final Account teacher = new Account("TEACHER");
  private final Account tutor = new Account("TUTOR");
  private final Account student = new Account("STUDENT");
  private final Account classmate = new Account("STUDENT");
  private final Account outsider = new Account("STUDENT");
  private final Account parent = new Account("PARENT");
  private final Account otherParent = new Account("PARENT");
  private String course;
  private String topic;

  @BeforeEach
  void prepareCourse() throws Exception {
    course =
        field(
            request(
                    teacher,
                    post("/api/courses"),
                    """
                    {"title":"%s","subject":"Biology","gradeLevel":8}
                    """
                        .formatted(COURSE_TITLE))
                .andExpect(status().isCreated()),
            "$.id");
    topic =
        field(
            request(
                    teacher,
                    post("/api/courses/" + course + "/topics"),
                    """
                    {"name":"%s"}
                    """
                        .formatted(TOPIC_NAME))
                .andExpect(status().isCreated()),
            "$.id");
    enroll(student);
  }

  @Test
  void publicationFansOutOnceAndKeepsPerAccountReadState() throws Exception {
    enroll(classmate);
    String lesson = draftLesson();
    publish(lesson);
    var event =
        new LessonPublished(
            UUID.fromString(lesson), 1, UUID.fromString(course), UUID.fromString(topic));
    transactions.executeWithoutResult(tx -> events.publishEvent(event));
    drainNotifications();

    String link = "/lessons/" + lesson;
    var studentInbox =
        inbox(student)
            .andExpect(jsonPath("$.totalElements").value(1))
            .andExpect(jsonPath("$.content[0].type").value("LESSON_PUBLISHED"))
            .andExpect(jsonPath("$.content[0].link").value(link));
    String studentId = field(studentInbox, "$.content[0].id");
    var classmateInbox =
        inbox(classmate)
            .andExpect(jsonPath("$.totalElements").value(1))
            .andExpect(jsonPath("$.content[0].link").value(link));
    String classmateId = field(classmateInbox, "$.content[0].id");
    inbox(outsider).andExpect(jsonPath("$.totalElements").value(0));
    inbox(teacher).andExpect(jsonPath("$.totalElements").value(0));
    inbox(parent).andExpect(jsonPath("$.totalElements").value(0));

    request(student, post(INBOX + "/" + classmateId + "/read"), null)
        .andExpect(status().isNotFound());
    request(student, post(INBOX + "/" + studentId + "/read"), null)
        .andExpect(status().isNoContent());
    String readAt =
        field(request(student, get(INBOX).param("unread", "false"), null), "$.content[0].readAt");
    assertThat(Instant.parse(readAt)).isNotNull();
    request(student, post(INBOX + "/" + studentId + "/read"), null)
        .andExpect(status().isNoContent());
    inbox(student).andExpect(jsonPath("$.content[0].readAt").value(readAt));
    unread(student, 0);
    unread(classmate, 1);
  }

  @Test
  void assignmentAutomaticGradeAndHumanOverrideReachTheRightPeople() throws Exception {
    String studentId = accountId(student);
    linkStudent(tutor, "/api/tutor-assignments", "tutorId", studentId);
    linkStudent(parent, "/api/guardian-links", "parentId", studentId);

    String question =
        field(
            request(
                    teacher,
                    post("/api/questions"),
                    """
                    {"courseId":"%s","topicId":"%s","type":"MCQ","difficulty":1,
                     "stem":"Which leaf structure controls water loss?",
                     "options":["Stoma","Petal","Stem","Root cap"],"correctOption":0}
                    """
                        .formatted(course, topic))
                .andExpect(status().isCreated()),
            "$.id");
    var assigned =
        request(
                teacher,
                post("/api/practice-assignments"),
                """
                {"studentId":"%s","courseId":"%s","title":"Leaf review","questionIds":["%s"]}
                """
                    .formatted(studentId, course, question))
            .andExpect(status().isCreated());
    String session = field(assigned, "$.id");
    String attempt = field(assigned, "$.items[0].attempt.id");

    drainNotifications();
    inbox(student)
        .andExpect(jsonPath("$.content[0].type").value("PRACTICE_ASSIGNED"))
        .andExpect(jsonPath("$.content[0].link").value("/practice/" + session));
    inbox(parent).andExpect(jsonPath("$.totalElements").value(0));
    inbox(tutor).andExpect(jsonPath("$.totalElements").value(0));

    String attemptPath = "/api/attempts/" + attempt;
    request(student, post(attemptPath + "/submit"), "{\"selectedOption\":0}")
        .andExpect(status().isAccepted());
    drainNotifications();
    inbox(student)
        .andExpect(jsonPath("$.totalElements").value(2))
        .andExpect(jsonPath("$.content[0].type").value("SESSION_GRADED"))
        .andExpect(
            jsonPath("$.content[0].body")
                .value("You finished practice in " + COURSE_TITLE + " with 100%."));
    String name = field(request(student, get("/api/me"), null), "$.displayName");
    String adultMessage = name + " finished practice in " + COURSE_TITLE + " with 100%.";
    for (Account adult : new Account[] {parent, tutor}) {
      inbox(adult)
          .andExpect(jsonPath("$.totalElements").value(1))
          .andExpect(jsonPath("$.content[0].type").value("SESSION_GRADED"))
          .andExpect(jsonPath("$.content[0].link").value("/practice/" + session + "/results"))
          .andExpect(jsonPath("$.content[0].body").value(adultMessage));
    }
    inbox(otherParent).andExpect(jsonPath("$.totalElements").value(0));

    var override = post(attemptPath + "/grade-override");
    request(teacher, override, "{\"score\":76,\"feedback\":\"Checked the answer\"}")
        .andExpect(status().isOk());
    drainNotifications();
    inbox(student)
        .andExpect(jsonPath("$.totalElements").value(3))
        .andExpect(jsonPath("$.content[0].type").value("ATTEMPT_GRADED"))
        .andExpect(jsonPath("$.content[0].body").value("You scored 76 on " + TOPIC_NAME + "."))
        .andExpect(jsonPath("$.content[1].type").value("SESSION_GRADED"))
        .andExpect(jsonPath("$.content[2].type").value("PRACTICE_ASSIGNED"));
    inbox(parent).andExpect(jsonPath("$.totalElements").value(1));

    request(student, post(INBOX + "/read-all"), null).andExpect(status().isNoContent());
    unread(student, 0);
    unread(parent, 1);
    unread(tutor, 1);
    request(student, get(INBOX).param("unread", "true"), null)
        .andExpect(jsonPath("$.totalElements").value(0));
    request(student, get(INBOX).param("unread", "false").param("size", "2"), null)
        .andExpect(jsonPath("$.content.length()").value(2))
        .andExpect(jsonPath("$.totalElements").value(3))
        .andExpect(jsonPath("$.totalPages").value(2));
  }

  @Test
  void generationMessagesDistinguishSuccessFailureAndRollback() throws Exception {
    UUID teacherId = UUID.fromString(accountId(teacher));
    UUID topicId = UUID.fromString(topic);
    var generated = new QuestionsGenerated(UUID.randomUUID(), teacherId, 3, false, topicId);
    var failed = new QuestionsGenerated(UUID.randomUUID(), teacherId, 0, true, topicId);
    transactions.executeWithoutResult(tx -> {
      events.publishEvent(generated);
      events.publishEvent(failed);
    });
    transactions.executeWithoutResult(tx -> {
      events.publishEvent(new QuestionsGenerated(UUID.randomUUID(), teacherId, 1, false, topicId));
      tx.setRollbackOnly();
    });
    drainNotifications();

    var teacherInbox = inbox(teacher).andExpect(jsonPath("$.totalElements").value(2));
    var titles =
        JsonPath.<List<String>>read(
            teacherInbox.andReturn().getResponse().getContentAsString(), "$.content[*].title");
    assertThat(titles)
        .containsExactlyInAnyOrder("Question generation complete", "Question generation failed");
    teacherInbox
        .andExpect(jsonPath("$.content[0].link").value("/questions?status=DRAFT"))
        .andExpect(jsonPath("$.content[1].link").value("/questions?status=DRAFT"));
    inbox(student).andExpect(jsonPath("$.totalElements").value(0));
  }

  @Test
  void recipientFailureLeavesThePublishedLessonCommitted() throws Exception {
    String lesson = draftLesson();
    UUID courseId = UUID.fromString(course);
    doThrow(IllegalStateException.class).when(recipients).enrolledStudents(courseId);
    publish(lesson);
    drainNotifications();

    verify(recipients).enrolledStudents(courseId);
    request(student, get("/api/lessons/" + lesson), null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.version").value(1));
    inbox(student).andExpect(jsonPath("$.totalElements").value(0));
  }

  private String draftLesson() throws Exception {
    return field(
        request(
                teacher,
                post("/api/courses/" + course + "/lessons"),
                """
                {"title":"How leaves reduce water loss","topicId":"%s",
                 "bodyMarkdown":"Some leaves close pores in dry conditions."}
                """
                    .formatted(topic))
            .andExpect(status().isCreated()),
        "$.id");
  }

  private void publish(String lesson) throws Exception {
    request(teacher, post("/api/lessons/" + lesson + "/submit"), null).andExpect(status().isOk());
    request(admin, post("/api/lessons/" + lesson + "/publish"), null).andExpect(status().isOk());
  }

  private void enroll(Account account) throws Exception {
    request(
            teacher,
            post("/api/courses/" + course + "/enrollments"),
            "{\"studentId\":\"%s\"}".formatted(accountId(account)))
        .andExpect(status().isCreated());
  }

  private void linkStudent(Account account, String path, String roleField, String studentId)
      throws Exception {
    request(
            admin,
            post(path),
            "{\"%s\":\"%s\",\"studentId\":\"%s\"}"
                .formatted(roleField, accountId(account), studentId))
        .andExpect(status().isCreated());
  }

  private String accountId(Account account) throws Exception {
    return field(request(account, get("/api/me"), null).andExpect(status().isOk()), "$.id");
  }

  private ResultActions inbox(Account account) throws Exception {
    return request(account, get(INBOX), null).andExpect(status().isOk());
  }

  private void unread(Account account, int count) throws Exception {
    request(account, get(INBOX + "/unread-count"), null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.count").value(count));
  }

  private void drainNotifications() throws Exception {
    executor.submit(() -> {}).get(10, TimeUnit.SECONDS);
  }

  private ResultActions request(Account account, MockHttpServletRequestBuilder request, String body)
      throws Exception {
    if (body != null) request.contentType(MediaType.APPLICATION_JSON).content(body);
    return mvc.perform(request.header(HttpHeaders.AUTHORIZATION, account.bearer()));
  }

  private static String field(ResultActions response, String path) throws Exception {
    return JsonPath.read(response.andReturn().getResponse().getContentAsString(), path);
  }

  private static final class Account {
    private final String bearer;

    Account(String role) {
      bearer =
          TestJwt.bearer(
              "notification-" + role.toLowerCase(Locale.ROOT) + "-" + UUID.randomUUID(), role);
    }

    String bearer() {
      return bearer;
    }
  }
}
