package io.github.samarthshubham.tutor.practice.service;

import io.github.samarthshubham.tutor.cms.api.LessonQuery;
import io.github.samarthshubham.tutor.cms.api.LessonRef;
import io.github.samarthshubham.tutor.common.api.ConflictException;
import io.github.samarthshubham.tutor.common.api.NotFoundException;
import io.github.samarthshubham.tutor.course.api.CourseAccess;
import io.github.samarthshubham.tutor.course.api.CourseQuery;
import io.github.samarthshubham.tutor.course.api.CourseStatus;
import io.github.samarthshubham.tutor.course.api.TopicRef;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
class QuestionBankScope {

  private final CourseAccess access;
  private final CourseQuery courses;
  private final LessonQuery lessons;

  QuestionBankScope(CourseAccess access, CourseQuery courses, LessonQuery lessons) {
    this.access = access;
    this.courses = courses;
    this.lessons = lessons;
  }

  void requireWritable(CurrentUser user, UUID courseId) {
    access.requireCourseManagement(user, courseId);
    var course =
        courses.findCourse(courseId).orElseThrow(() -> new NotFoundException("Course not found"));
    if (course.status() == CourseStatus.ARCHIVED) {
      throw new ConflictException("Course is archived");
    }
  }

  TopicRef requireTopic(UUID courseId, UUID topicId) {
    return courses
        .findTopic(topicId)
        .filter(topic -> topic.courseId().equals(courseId))
        .orElseThrow(() -> new NotFoundException("Topic not found"));
  }

  LessonRef requireLesson(UUID lessonId) {
    return lessons
        .findLesson(lessonId)
        .orElseThrow(() -> new NotFoundException("Lesson not found"));
  }

  void requireLessonInCourse(UUID courseId, UUID lessonId) {
    if (lessonId != null && !requireLesson(lessonId).courseId().equals(courseId)) {
      throw new NotFoundException("Lesson not found");
    }
  }
}
