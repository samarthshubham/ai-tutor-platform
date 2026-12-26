package io.github.samarthshubham.tutor.notify.service;

import io.github.samarthshubham.tutor.cms.api.LessonQuery;
import io.github.samarthshubham.tutor.course.api.CourseDeleting;
import io.github.samarthshubham.tutor.practice.api.PracticeRecordQuery;
import io.github.samarthshubham.tutor.practice.api.SessionDeleted;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.event.EventListener;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

@Component
class NotificationDeletion {

  private final LessonQuery lessons;
  private final PracticeRecordQuery practice;
  private final NamedParameterJdbcTemplate jdbc;

  NotificationDeletion(
      LessonQuery lessons, PracticeRecordQuery practice, NamedParameterJdbcTemplate jdbc) {
    this.lessons = lessons;
    this.practice = practice;
    this.jdbc = jdbc;
  }

  @EventListener
  @Order(CourseDeleting.NOTIFICATIONS)
  public void courseDeleting(CourseDeleting event) {
    var subjects = new ArrayList<UUID>(lessons.lessonIdsOf(event.courseId()));
    subjects.addAll(practice.sessionAttemptAndJobIdsOf(event.courseId()));
    deleteAbout(subjects);
  }

  @EventListener
  public void sessionDeleted(SessionDeleted event) {
    var subjects = new ArrayList<UUID>(event.attemptIds());
    subjects.add(event.sessionId());
    deleteAbout(subjects);
  }

  private void deleteAbout(Collection<UUID> subjectIds) {
    if (subjectIds.isEmpty()) return;
    List<String> ids = subjectIds.stream().map(UUID::toString).toList();
    jdbc.update(
        "delete from notification where split_part(dedupe_key, ':', 2) in (:ids)",
        Map.of("ids", ids));
  }
}
