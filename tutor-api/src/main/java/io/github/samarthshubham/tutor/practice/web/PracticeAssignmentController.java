package io.github.samarthshubham.tutor.practice.web;

import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.practice.service.SessionService;
import io.github.samarthshubham.tutor.practice.service.SessionView;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/practice-assignments")
@PreAuthorize("hasAnyRole('TEACHER', 'TUTOR')")
public class PracticeAssignmentController {

  public record AssignRequest(
      @NotNull UUID studentId,
      @NotNull UUID courseId,
      @NotBlank @Size(max = 200) String title,
      @NotEmpty List<@NotNull UUID> questionIds,
      Instant dueAt) {}

  private final SessionService service;

  public PracticeAssignmentController(SessionService service) {
    this.service = service;
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  @Operation(summary = "Assign a practice session to a student")
  public SessionView assign(CurrentUser user, @Valid @RequestBody AssignRequest request) {
    return service.assign(
        user,
        request.studentId(),
        request.courseId(),
        request.title(),
        request.questionIds(),
        request.dueAt());
  }
}
