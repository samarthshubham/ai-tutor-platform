package io.github.samarthshubham.tutor.mastery.service;

import io.github.samarthshubham.tutor.course.api.CourseDeleting;
import org.springframework.context.event.EventListener;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
class CourseLearnerRecordsDeletion {

  private final JdbcTemplate jdbc;

  CourseLearnerRecordsDeletion(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  @EventListener
  @Order(CourseDeleting.LEARNER_RECORDS)
  public void deleting(CourseDeleting event) {
    jdbc.update("delete from chat_conversation where course_id = ?", event.courseId());
    jdbc.update(
        "delete from topic_mastery where topic_id in (select id from topic where course_id = ?)",
        event.courseId());
  }
}
