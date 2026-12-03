package io.github.samarthshubham.tutor.notify.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import io.github.samarthshubham.tutor.course.api.CourseQuery;
import io.github.samarthshubham.tutor.course.api.CourseRef;
import io.github.samarthshubham.tutor.course.api.CourseStatus;
import io.github.samarthshubham.tutor.course.api.TopicRef;
import io.github.samarthshubham.tutor.identity.api.RelationshipQuery;
import io.github.samarthshubham.tutor.practice.api.AttemptGraded;
import io.github.samarthshubham.tutor.practice.api.QuestionsGenerated;
import io.github.samarthshubham.tutor.practice.api.SessionGraded;
import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class NotificationTemplatesTest {
  private final CourseQuery courses = mock(CourseQuery.class);
  private final NotificationTemplates templates =
      new NotificationTemplates(courses, mock(RelationshipQuery.class));
  private final UUID course = UUID.randomUUID();
  private final UUID topic = UUID.randomUUID();
  private final UUID teacher = UUID.randomUUID();
  private final UUID session = UUID.randomUUID();
  private final UUID student = UUID.randomUUID();

  @BeforeEach
  void names() {
    when(courses.findCourse(course))
        .thenReturn(Optional.of(new CourseRef(course, "Biology", teacher, CourseStatus.ACTIVE)));
    when(courses.findTopic(topic))
        .thenReturn(Optional.of(new TopicRef(topic, course, "Plant cells", 1)));
  }

  @Test
  void usesExpectedRoutesAndDisplaysScoresAsPlainNumbers() {
    var lesson = UUID.randomUUID();
    assertThat(templates.lessonPublished(lesson, topic).link()).isEqualTo("/lessons/" + lesson);
    assertThat(templates.practiceAssigned(session, course).body()).contains("Biology");
    assertThat(templates.practiceAssigned(session, course).link())
        .isEqualTo("/practice/" + session);

    var attempt =
        new AttemptGraded(
            UUID.randomUUID(), session, student, topic, new BigDecimal("70.00"), "HUMAN");
    assertThat(templates.attemptGraded(attempt).body()).isEqualTo("You scored 70 on Plant cells.");
    assertThat(templates.attemptGraded(attempt).link())
        .isEqualTo("/practice/" + session + "/results");

    var grade = new SessionGraded(session, student, course, new BigDecimal("76.50"));
    assertThat(templates.sessionGraded(grade, "You").body())
        .isEqualTo("You finished practice in Biology with 76.5%.");
    assertThat(templates.sessionGraded(grade, "Sam").body())
        .isEqualTo("Sam finished practice in Biology with 76.5%.");
  }

  @Test
  void distinguishesFailedAndSuccessfulGenerationAndHandlesSingularDraft() {
    var job = UUID.randomUUID();
    var failed = templates.questionsGenerated(new QuestionsGenerated(job, teacher, 0, true, topic));
    var one = templates.questionsGenerated(new QuestionsGenerated(job, teacher, 1, false, topic));
    var zero = templates.questionsGenerated(new QuestionsGenerated(job, teacher, 0, false, topic));

    assertThat(failed.title()).isEqualTo("Question generation failed");
    assertThat(failed.body()).contains("Plant cells");
    assertThat(one.body()).startsWith("1 draft is ready");
    assertThat(zero.body()).startsWith("0 drafts are ready");
    assertThat(one.link()).isEqualTo("/questions?status=DRAFT");
    assertThat(failed.link()).isEqualTo(one.link());
  }
}
