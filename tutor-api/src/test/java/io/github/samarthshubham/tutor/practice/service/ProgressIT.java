package io.github.samarthshubham.tutor.practice.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import io.github.samarthshubham.tutor.support.TestJwt;
import jakarta.persistence.EntityManagerFactory;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.bean.override.convention.TestBean;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

class ProgressIT extends GradingScenario {

  @Autowired EntityManagerFactory entityManagerFactory;

  @TestBean(methodName = "fixedClock")
  Clock clock;

  static Clock fixedClock() {
    return Clock.fixed(Instant.parse("2026-11-19T00:17:00Z"), ZoneOffset.UTC);
  }

  @Test
  void usesEffectiveScoresAndLeavesTheGradeOnItsFirstUtcDayAfterOverride() throws Exception {
    request(student, post(path(mcq) + "/submit"), "{\"selectedOption\":0}")
        .andExpect(status().isAccepted());
    gradeDate(mcq, "2026-11-05T23:59:59Z");
    submitWritten();
    awaitStatus("GRADED");
    gradeDate(written, "2026-11-06T00:00:00Z");

    request(student, studentProgress(studentId), null)
        .andExpect(jsonPath("$.averageScore").value(75));
    request(teacher, courseProgress(), null)
        .andExpect(jsonPath("$.topics[0].averageMastery").value(0.85));

    request(
            teacher,
            post(path(written) + "/grade-override"),
            "{\"score\":40,\"feedback\":\"Explain where a leaf gets its energy.\"}")
        .andExpect(status().isOk());

    request(student, studentProgress(studentId), null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.sessionsCompleted").value(1))
        .andExpect(jsonPath("$.attemptsGraded").value(2))
        .andExpect(jsonPath("$.averageScore").value(70))
        .andExpect(jsonPath("$.scoreByDay.length()").value(1))
        .andExpect(jsonPath("$.scoreByDay[0].date").value("2026-11-06"))
        .andExpect(jsonPath("$.scoreByDay[0].averageScore").value(40))
        .andExpect(jsonPath("$.scoreByDay[0].attempts").value(1))
        .andExpect(jsonPath("$.recentAttempts[0].attemptId").value(written))
        .andExpect(jsonPath("$.recentAttempts[0].gradedAt").value("2026-11-06T00:00:00Z"))
        .andExpect(jsonPath("$.recentAttempts[1].attemptId").value(mcq))
        .andExpect(
            jsonPath("$.recentAttempts[0].questionStem").value("Explain why a leaf needs light."));
    request(teacher, courseProgress(), null)
        .andExpect(jsonPath("$.topics[0].averageMastery").value(0.82))
        .andExpect(jsonPath("$.studentSummaries[0].averageMastery").value(0.82))
        .andExpect(jsonPath("$.studentSummaries[0].lastActiveAt").value("2026-11-06T00:00:00Z"));
  }

  @Test
  void returnsClassAggregatesAndKeepsQueryCountsConstantForTenStudents() throws Exception {
    var otherId = actorId("STUDENT");
    var coursePath = courseProgress();
    assertEmptyStudentProgress();

    var statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
    statistics.setStatisticsEnabled(true);
    try {
      long oneStudent = classStatements(statistics, coursePath, 1);
      long emptyStudent = studentStatements(statistics, 0);
      for (int i = 0; i < 9; i++) {
        enroll(i == 0 ? otherId : actorId("STUDENT"));
      }
      request(student, post(path(mcq) + "/submit"), "{\"selectedOption\":1}")
          .andExpect(status().isAccepted());

      var tenStudents = classStatements(statistics, coursePath, 10);
      assertThat(tenStudents).isEqualTo(oneStudent).isLessThanOrEqualTo(10);
      assertThat(studentStatements(statistics, 1)).isEqualTo(emptyStudent).isLessThanOrEqualTo(11);
    } finally {
      statistics.setStatisticsEnabled(false);
    }

    request(teacher, coursePath, null)
        .andExpect(jsonPath("$.topics[0].topicId").value(topic))
        .andExpect(jsonPath("$.topics[0].studentsBelowDeveloping").value(1))
        .andExpect(jsonPath("$.topics[0].averageMastery").value(0))
        .andExpect(
            jsonPath(
                    "$.studentSummaries[?(@.studentId == '%s')].attemptsGraded"
                        .formatted(studentId))
                .value(org.hamcrest.Matchers.contains(1)))
        .andExpect(
            jsonPath("$.studentSummaries[?(@.studentId == '%s')].lastActiveAt".formatted(otherId))
                .value(org.hamcrest.Matchers.contains(nullValue())));
  }

  @Test
  void summaryAuthorizationUsesRelationshipsAndCourseOwnership() throws Exception {
    String parent = actor("PARENT");
    String tutor = actor("TUTOR");
    String admin = actor("ADMIN");
    for (var outsider : new String[] {actor("STUDENT"), actor("TEACHER"), parent, tutor}) {
      request(outsider, studentProgress(studentId), null).andExpect(status().isNotFound());
    }
    link(admin, parent, "guardian-links", "parentId");
    link(admin, tutor, "tutor-assignments", "tutorId");
    for (var viewer : new String[] {student, teacher, parent, tutor, admin}) {
      request(viewer, studentProgress(studentId), null).andExpect(status().isOk());
    }
    request(teacher, studentProgress(actorId("STUDENT")), null).andExpect(status().isNotFound());
    request(actor("TEACHER"), courseProgress(), null).andExpect(status().isNotFound());
    request(admin, courseProgress(), null).andExpect(status().isOk());
    for (var viewer : new String[] {student, parent, tutor}) {
      request(viewer, courseProgress(), null).andExpect(status().isForbidden());
    }
  }

  private void assertEmptyStudentProgress() throws Exception {
    request(student, studentProgress(studentId), null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.sessionsCompleted").value(0))
        .andExpect(jsonPath("$.attemptsGraded").value(0))
        .andExpect(jsonPath("$.averageScore").value(0))
        .andExpect(jsonPath("$.scoreByDay").isEmpty())
        .andExpect(jsonPath("$.weakTopics").isEmpty())
        .andExpect(jsonPath("$.recentAttempts").isEmpty());
  }

  private long classStatements(Statistics stats, MockHttpServletRequestBuilder path, int students)
      throws Exception {
    stats.clear();
    request(teacher, path, null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.students").value(students))
        .andExpect(jsonPath("$.studentSummaries.length()").value(students));
    return stats.getPrepareStatementCount();
  }

  private long studentStatements(Statistics stats, int attempts) throws Exception {
    var path = studentProgress(studentId);
    stats.clear();
    request(student, path, null)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.attemptsGraded").value(attempts));
    return stats.getPrepareStatementCount();
  }

  private void gradeDate(String attempt, String when) {
    jdbc.update(
        "update grade set created_at = cast(? as timestamptz) where attempt_id = ?",
        when,
        UUID.fromString(attempt));
  }

  private UUID courseId() {
    return jdbc.queryForObject(
        "select course_id from practice_session where id = ?",
        UUID.class,
        UUID.fromString(session));
  }

  private MockHttpServletRequestBuilder studentProgress(String who) {
    return get("/api/students/" + who + "/progress").param("courseId", courseId().toString());
  }

  private MockHttpServletRequestBuilder courseProgress() {
    return get("/api/courses/" + courseId() + "/progress");
  }

  private void enroll(String who) throws Exception {
    request(
            teacher,
            post("/api/courses/" + courseId() + "/enrollments"),
            "{\"studentId\":\"%s\"}".formatted(who))
        .andExpect(status().isCreated());
  }

  private void link(String admin, String viewer, String endpoint, String field) throws Exception {
    request(
            admin,
            post("/api/" + endpoint),
            "{\"%s\":\"%s\",\"studentId\":\"%s\"}"
                .formatted(field, field(request(viewer, get("/api/me"), null), "$.id"), studentId))
        .andExpect(status().isCreated());
  }

  private String actorId(String role) throws Exception {
    return field(request(actor(role), get("/api/me"), null), "$.id");
  }

  private static String actor(String role) {
    return TestJwt.bearer(UUID.randomUUID().toString(), role);
  }
}
