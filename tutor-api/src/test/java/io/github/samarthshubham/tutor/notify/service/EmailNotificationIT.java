package io.github.samarthshubham.tutor.notify.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import io.github.samarthshubham.tutor.practice.api.PracticeAssigned;
import io.github.samarthshubham.tutor.support.IntegrationTest;
import io.github.samarthshubham.tutor.support.TestJwt;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.GenericContainer;

class EmailNotificationIT extends IntegrationTest {
  private static final String PREFERENCES = "/api/notification-preferences";
  private static final String INBOX = "/api/notifications";
  private static final String COURSE_TITLE = "Coastal Ecology Workshop";
  private static final String OPT_OUT =
      """
      {"emailEnabled":false,"mutedTypes":[]}
      """;
  private static final GenericContainer<?> MAILPIT =
      new GenericContainer<>("axllent/mailpit:v1.33.1").withExposedPorts(1025, 8025);

  static {
    MAILPIT.start();
  }

  @DynamicPropertySource
  static void mailProperties(DynamicPropertyRegistry properties) {
    properties.add("spring.mail.host", MAILPIT::getHost);
    properties.add("spring.mail.port", () -> MAILPIT.getMappedPort(1025));
    properties.add("spring.mail.properties.mail.smtp.connectiontimeout", () -> "1000");
    properties.add("spring.mail.properties.mail.smtp.timeout", () -> "1000");
  }

  @Autowired MockMvc mvc;
  @Autowired ApplicationEventPublisher events;
  @Autowired TransactionTemplate transactions;
  @Autowired JdbcTemplate jdbc;
  @Autowired JavaMailSenderImpl smtp;
  @Autowired EmailRetryTask retry;

  @Autowired
  @Qualifier("notificationExecutor")
  ThreadPoolTaskExecutor executor;

  private final Account teacher = Account.withRole("TEACHER");
  private final Account student = Account.withRole("STUDENT");
  private UUID studentId;
  private UUID courseId;

  @BeforeEach
  void setUp() throws Exception {
    studentId = UUID.fromString(field(request(student, get("/api/me"), null), "$.id"));
    courseId =
        UUID.fromString(
            field(
                request(
                        teacher,
                        post("/api/courses"),
                        """
                        {"title":"%s","subject":"Biology","gradeLevel":8}
                        """
                            .formatted(COURSE_TITLE))
                    .andExpect(status().isCreated()),
                "$.id"));
  }

  @Test
  void sendsOnlyOneEmailAfterCommitForADuplicateEvent() throws Exception {
    UUID session = UUID.randomUUID();
    publish(session);
    publish(session);

    String id = onlyMessage();
    String message = mailpit("/api/v1/message/" + id);
    assertThat(JsonPath.<String>read(message, "$.From.Address")).isEqualTo("no-reply@tutor.local");
    assertThat(JsonPath.<String>read(message, "$.Subject")).isEqualTo("New practice assigned");
    assertThat(JsonPath.<String>read(message, "$.Text"))
        .contains(COURSE_TITLE, "http://localhost:4310/practice/" + session);
    assertThat(emailedCount()).isEqualTo(1);
    inboxCount(1);
  }

  @Test
  void optOutKeepsInAppNotificationsAndPreferencesPrivate() throws Exception {
    request(student, put(PREFERENCES), OPT_OUT).andExpect(status().isOk());
    request(student, get(PREFERENCES), null).andExpect(jsonPath("$.emailEnabled").value(false));
    request(teacher, get(PREFERENCES), null).andExpect(jsonPath("$.emailEnabled").value(true));
    request(
            student,
            put(PREFERENCES),
            """
            {"emailEnabled":true,"mutedTypes":["COURSE_ARCHIVED"]}
            """)
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

    publish(UUID.randomUUID());
    retry.retry();

    inboxCount(1);
    assertThat(emailedCount()).isZero();
    assertThat(messages()).isEmpty();
  }

  @Test
  void mutingATypePreventsInAppAndEmailDelivery() throws Exception {
    request(
            student,
            put(PREFERENCES),
            """
            {"emailEnabled":true,"mutedTypes":["PRACTICE_ASSIGNED"]}
            """)
        .andExpect(status().isOk());
    request(student, get(PREFERENCES), null)
        .andExpect(jsonPath("$.mutedTypes[0]").value("PRACTICE_ASSIGNED"));

    publish(UUID.randomUUID());

    inboxCount(0);
    assertThat(messages()).isEmpty();
  }

  @Test
  void smtpOutageLeavesARetryableNotificationAndRetrySendsOnce() throws Exception {
    int originalPort = smtp.getPort();
    smtp.setPort(MAILPIT.getMappedPort(8025));
    try {
      publish(UUID.randomUUID());
      inboxCount(1);
      assertThat(emailedCount()).isZero();
    } finally {
      smtp.setPort(originalPort);
    }

    retry.retry();
    retry.retry();

    onlyMessage();
    assertThat(emailedCount()).isEqualTo(1);
  }

  private void publish(UUID session) throws Exception {
    transactions.executeWithoutResult(tx ->
        events.publishEvent(new PracticeAssigned(session, studentId, UUID.randomUUID(), courseId)));
    executor.submit(() -> {}).get(10, TimeUnit.SECONDS);
  }

  private void inboxCount(int count) throws Exception {
    request(student, get(INBOX), null).andExpect(jsonPath("$.totalElements").value(count));
  }

  private int emailedCount() {
    return jdbc.queryForObject(
        "select count(*) from notification where user_id = ? and emailed_at is not null",
        Integer.class,
        studentId);
  }

  private String onlyMessage() throws Exception {
    var messages = messages();
    assertThat(messages).hasSize(1);
    return messages.getFirst();
  }

  private List<String> messages() throws Exception {
    return JsonPath.read(
        mailpit("/api/v1/messages"),
        "$.messages[?(@.To[0].Address == '" + student.username() + "@tutor.local')].ID");
  }

  private static String mailpit(String path) throws Exception {
    var uri = URI.create("http://" + MAILPIT.getHost() + ":" + MAILPIT.getMappedPort(8025) + path);
    try (var client = HttpClient.newHttpClient()) {
      var response =
          client.send(
              HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(5)).build(),
              HttpResponse.BodyHandlers.ofString());
      assertThat(response.statusCode()).isEqualTo(200);
      return response.body();
    }
  }

  private ResultActions request(Account who, MockHttpServletRequestBuilder request, String body)
      throws Exception {
    if (body != null) request.contentType(MediaType.APPLICATION_JSON).content(body);
    return mvc.perform(request.header(HttpHeaders.AUTHORIZATION, who.bearer()));
  }

  private static String field(ResultActions response, String path) throws Exception {
    return JsonPath.read(response.andReturn().getResponse().getContentAsString(), path);
  }

  private record Account(String username, String bearer) {
    static Account withRole(String role) {
      String username = "email-preferences-" + UUID.randomUUID();
      return new Account(username, TestJwt.bearer(username, role));
    }
  }
}
