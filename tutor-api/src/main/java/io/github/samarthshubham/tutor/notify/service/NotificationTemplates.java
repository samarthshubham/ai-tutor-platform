package io.github.samarthshubham.tutor.notify.service;

import io.github.samarthshubham.tutor.course.api.CourseQuery;
import io.github.samarthshubham.tutor.identity.api.RelationshipQuery;
import io.github.samarthshubham.tutor.practice.api.AttemptGraded;
import io.github.samarthshubham.tutor.practice.api.QuestionsGenerated;
import io.github.samarthshubham.tutor.practice.api.SessionGraded;
import java.math.BigDecimal;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
class NotificationTemplates {
  record Text(String title, String body, String link) {}

  private final CourseQuery courses;
  private final RelationshipQuery relationships;

  NotificationTemplates(CourseQuery courses, RelationshipQuery relationships) {
    this.courses = courses;
    this.relationships = relationships;
  }

  Text lessonPublished(UUID lessonId, UUID topicId) {
    return new Text(
        "New lesson published",
        "A new lesson is available in " + topicName(topicId) + ".",
        "/lessons/" + lessonId);
  }

  Text practiceAssigned(UUID sessionId, UUID courseId) {
    return new Text(
        "New practice assigned",
        "You have new practice in " + courseTitle(courseId) + ".",
        "/practice/" + sessionId);
  }

  Text attemptGraded(AttemptGraded event) {
    return new Text(
        "Your answer was graded",
        "You scored " + score(event.score()) + " on " + topicName(event.topicId()) + ".",
        resultsLink(event.sessionId()));
  }

  Text sessionGraded(SessionGraded event, String studentName) {
    return new Text(
        "Practice results are ready",
        studentName
            + " finished practice in "
            + courseTitle(event.courseId())
            + " with "
            + score(event.averageScore())
            + "%.",
        resultsLink(event.sessionId()));
  }

  Text questionsGenerated(QuestionsGenerated event) {
    String topic = topicName(event.topicId());
    String link = "/questions?status=DRAFT";
    if (event.failed()) {
      return new Text(
          "Question generation failed",
          "Questions could not be generated for " + topic + ".",
          link);
    }
    return new Text(
        "Question generation complete",
        event.createdCount()
            + (event.createdCount() == 1 ? " draft is" : " drafts are")
            + " ready for review in "
            + topic
            + ".",
        link);
  }

  String studentName(UUID studentId) {
    return relationships.findUser(studentId).orElseThrow().displayName();
  }

  private String courseTitle(UUID courseId) {
    return courses.findCourse(courseId).orElseThrow().title();
  }

  private String topicName(UUID topicId) {
    return courses.findTopic(topicId).orElseThrow().name();
  }

  private static String score(BigDecimal score) {
    return score.stripTrailingZeros().toPlainString();
  }

  private static String resultsLink(UUID sessionId) {
    return "/practice/" + sessionId + "/results";
  }
}
