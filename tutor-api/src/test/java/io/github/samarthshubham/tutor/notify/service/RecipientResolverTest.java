package io.github.samarthshubham.tutor.notify.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import io.github.samarthshubham.tutor.course.api.CourseQuery;
import io.github.samarthshubham.tutor.identity.api.RelationshipQuery;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class RecipientResolverTest {
  private final CourseQuery courses = mock(CourseQuery.class);
  private final RelationshipQuery relationships = mock(RelationshipQuery.class);
  private final RecipientResolver resolver = new RecipientResolver(courses, relationships);

  @Test
  void findsOnlyTheEnrolledStudents() {
    var course = UUID.randomUUID();
    var student = UUID.randomUUID();
    when(courses.studentIdsOf(course)).thenReturn(Set.of(student));
    assertThat(resolver.enrolledStudents(course)).containsExactly(student);
    assertThat(resolver.enrolledStudents(UUID.randomUUID())).isEmpty();
  }

  @Test
  void combinesLinkedParentsAndTutorsWithoutDuplicates() {
    var student = UUID.randomUUID();
    var parent = UUID.randomUUID();
    var tutor = UUID.randomUUID();
    var another = UUID.randomUUID();
    when(relationships.parentIdsOfStudent(student)).thenReturn(Set.of(parent, another));
    when(relationships.tutorIdsOfStudent(student)).thenReturn(Set.of(tutor, another));
    assertThat(resolver.linkedAdults(student)).containsExactlyInAnyOrder(parent, tutor, another);
  }
}
