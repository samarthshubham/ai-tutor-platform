package io.github.samarthshubham.tutor.practice.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import io.github.samarthshubham.tutor.ai.api.RecentAttempt;
import io.github.samarthshubham.tutor.ai.api.StudentContextProvider;
import io.github.samarthshubham.tutor.ai.api.WeakTopic;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class StudentContextProviderIT extends GradingScenario {
  @Autowired StudentContextProvider context;

  @Test
  void returnsOnlyTheThreeWeakestAttemptedTopicsAndCapsRecentAttempts() throws Exception {
    var studentUuid = UUID.fromString(studentId);
    var course =
        jdbc.queryForObject(
            "select course_id from practice_session where id = ?",
            UUID.class,
            UUID.fromString(session));
    var anotherCourse = UUID.randomUUID();
    assertThat(context.weakTopics(studentUuid, course)).isEmpty();
    assertThat(context.recentAttempts(studentUuid, course, 5)).isEmpty();

    request(student, post(path(mcq) + "/submit"), "{\"selectedOption\":1}")
        .andExpect(status().isAccepted());
    jdbc.update(
        "update grade set created_at = '2026-11-14T12:00:00Z' where attempt_id = ?",
        UUID.fromString(mcq));
    submitWritten();
    awaitStatus("GRADED");
    request(
            teacher,
            post(path(written) + "/grade-override"),
            "{\"score\":50,\"feedback\":\"Describe how the light is used.\"}")
        .andExpect(status().isOk());
    addMastery(course, "Water transport", "0.230");
    addMastery(course, "Leaf structure", "0.420");
    addMastery(course, "Plant development", "0.710");
    addMastery(course, "Plant cells", "0.750");

    assertThat(context.weakTopics(studentUuid, course))
        .containsExactly(
            new WeakTopic("Plant energy", 0.15),
            new WeakTopic("Water transport", 0.23),
            new WeakTopic("Leaf structure", 0.42));
    assertThat(context.recentAttempts(studentUuid, course, 1))
        .singleElement()
        .satisfies(attempt -> {
          assertThat(attempt.questionStem()).isEqualTo("Explain why a leaf needs light.");
          assertThat(attempt.topicName()).isEqualTo("Plant energy");
          assertThat(attempt.score()).isEqualTo(50);
        });
    assertThat(context.recentAttempts(studentUuid, course, 5))
        .extracting(RecentAttempt::score)
        .containsExactly(50.0, 0.0);
    assertThat(context.recentAttempts(studentUuid, course, 0)).isEmpty();
    assertThat(context.weakTopics(studentUuid, anotherCourse)).isEmpty();
    assertThat(context.recentAttempts(studentUuid, anotherCourse, 5)).isEmpty();

    jdbc.update(
        """
        update question set source = 'AI', status = 'DRAFT'
        where id = (select question_id from attempt where id = ?)
        """,
        UUID.fromString(written));
    assertThat(context.recentAttempts(studentUuid, course, 5))
        .extracting(RecentAttempt::score)
        .containsExactly(0.0);
  }

  private void addMastery(UUID course, String name, String value) throws Exception {
    var topicId =
        field(
            request(
                    teacher,
                    post("/api/courses/" + course + "/topics"),
                    "{\"name\":\"%s\"}".formatted(name))
                .andExpect(status().isCreated()),
            "$.id");
    jdbc.update(
        """
        insert into topic_mastery (student_id, topic_id, mastery, attempts, created_at, updated_at)
        values (?, ?, cast(? as numeric), 1, now(), now())
        """,
        UUID.fromString(studentId),
        UUID.fromString(topicId),
        value);
  }
}
