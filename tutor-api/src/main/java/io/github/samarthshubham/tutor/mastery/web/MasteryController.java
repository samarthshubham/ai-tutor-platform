package io.github.samarthshubham.tutor.mastery.web;

import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.mastery.service.MasteryResponse;
import io.github.samarthshubham.tutor.mastery.service.MasteryService;
import io.swagger.v3.oas.annotations.Operation;
import java.util.List;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@PreAuthorize("hasAnyRole('ADMIN', 'TEACHER', 'TUTOR', 'STUDENT', 'PARENT')")
public class MasteryController {
  private final MasteryService mastery;

  public MasteryController(MasteryService mastery) {
    this.mastery = mastery;
  }

  @GetMapping("/api/students/{studentId}/mastery")
  @Operation(summary = "Read a student's mastery of attempted topics in a course")
  public List<MasteryResponse> get(
      CurrentUser user, @PathVariable UUID studentId, @RequestParam UUID courseId) {
    return mastery.get(user, studentId, courseId);
  }
}
