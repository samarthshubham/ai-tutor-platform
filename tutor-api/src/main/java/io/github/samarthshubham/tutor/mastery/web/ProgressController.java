package io.github.samarthshubham.tutor.mastery.web;

import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.mastery.service.CourseProgress;
import io.github.samarthshubham.tutor.mastery.service.ProgressService;
import io.github.samarthshubham.tutor.mastery.service.StudentProgress;
import io.swagger.v3.oas.annotations.Operation;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ProgressController {
  private final ProgressService progress;

  public ProgressController(ProgressService progress) {
    this.progress = progress;
  }

  @GetMapping("/api/students/{studentId}/progress")
  @Operation(summary = "Read a student's practice progress in a course")
  @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER', 'TUTOR', 'STUDENT', 'PARENT')")
  public StudentProgress student(
      CurrentUser user, @PathVariable UUID studentId, @RequestParam UUID courseId) {
    return progress.student(user, studentId, courseId);
  }

  @GetMapping("/api/courses/{courseId}/progress")
  @Operation(summary = "Read class progress for a course")
  @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER')")
  public CourseProgress course(CurrentUser user, @PathVariable UUID courseId) {
    return progress.course(user, courseId);
  }
}
