package io.github.samarthshubham.tutor.cms.service;

import io.github.samarthshubham.tutor.ai.api.ContentIndexer;
import io.github.samarthshubham.tutor.cms.domain.LessonRepository;
import io.github.samarthshubham.tutor.common.api.ConflictException;
import io.github.samarthshubham.tutor.course.api.CourseDeleting;
import org.springframework.context.event.EventListener;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
class CourseLessonsDeletion {

  private final LessonRepository lessons;
  private final ContentIndexer indexer;
  private final JdbcTemplate jdbc;

  CourseLessonsDeletion(LessonRepository lessons, ContentIndexer indexer, JdbcTemplate jdbc) {
    this.lessons = lessons;
    this.indexer = indexer;
    this.jdbc = jdbc;
  }

  @EventListener
  @Order(CourseDeleting.CONTENT)
  public void deleting(CourseDeleting event) {
    var lessonIds = lessons.idsByCourse(event.courseId());
    Boolean indexing =
        jdbc.queryForObject(
            """
            select exists (
              select 1 from lesson_index i join lesson l on l.id = i.lesson_id
              where l.course_id = ? and i.status = 'INDEXING')
            """,
            Boolean.class,
            event.courseId());
    if (Boolean.TRUE.equals(indexing)) {
      throw new ConflictException("A lesson in this course is still being indexed");
    }
    lessonIds.forEach(indexer::remove);
    jdbc.update(
        "delete from lesson_index where lesson_id in (select id from lesson where course_id = ?)",
        event.courseId());
    jdbc.update(
        "delete from lesson_version where lesson_id in (select id from lesson where course_id = ?)",
        event.courseId());
    jdbc.update("delete from lesson where course_id = ?", event.courseId());
  }
}
