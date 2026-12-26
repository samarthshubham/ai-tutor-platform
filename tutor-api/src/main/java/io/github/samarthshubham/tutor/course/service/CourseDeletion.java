package io.github.samarthshubham.tutor.course.service;

import io.github.samarthshubham.tutor.common.api.ConflictException;
import io.github.samarthshubham.tutor.common.api.NotFoundException;
import io.github.samarthshubham.tutor.course.api.CourseAccess;
import io.github.samarthshubham.tutor.course.api.CourseDeleting;
import io.github.samarthshubham.tutor.course.domain.Course;
import io.github.samarthshubham.tutor.course.domain.CourseRepository;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CourseDeletion {

  private final CourseRepository courses;
  private final CourseAccess access;
  private final ApplicationEventPublisher events;
  private final JdbcTemplate jdbc;

  CourseDeletion(
      CourseRepository courses,
      CourseAccess access,
      ApplicationEventPublisher events,
      JdbcTemplate jdbc) {
    this.courses = courses;
    this.access = access;
    this.events = events;
    this.jdbc = jdbc;
  }

  @Transactional
  public void delete(CurrentUser user, UUID courseId) {
    access.requireCourseManagement(user, courseId);
    Course course =
        courses.lockCourse(courseId).orElseThrow(() -> new NotFoundException("Course not found"));
    if (!course.isArchived()) {
      throw new ConflictException("Archive the course before deleting it");
    }
    events.publishEvent(new CourseDeleting(courseId));
    jdbc.update("delete from enrollment where course_id = ?", courseId);
    jdbc.update("delete from topic where course_id = ?", courseId);
    courses.delete(course);
    courses.flush();
  }
}
