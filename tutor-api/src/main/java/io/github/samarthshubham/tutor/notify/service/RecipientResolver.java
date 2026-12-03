package io.github.samarthshubham.tutor.notify.service;

import io.github.samarthshubham.tutor.course.api.CourseQuery;
import io.github.samarthshubham.tutor.identity.api.RelationshipQuery;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
class RecipientResolver {
  private final CourseQuery courses;
  private final RelationshipQuery relationships;

  RecipientResolver(CourseQuery courses, RelationshipQuery relationships) {
    this.courses = courses;
    this.relationships = relationships;
  }

  Set<UUID> enrolledStudents(UUID courseId) {
    return courses.studentIdsOf(courseId);
  }

  Set<UUID> linkedAdults(UUID studentId) {
    var recipients = new HashSet<>(relationships.parentIdsOfStudent(studentId));
    recipients.addAll(relationships.tutorIdsOfStudent(studentId));
    recipients.remove(studentId);
    return recipients;
  }
}
