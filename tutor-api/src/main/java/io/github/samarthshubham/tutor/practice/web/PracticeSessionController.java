package io.github.samarthshubham.tutor.practice.web;

import io.github.samarthshubham.tutor.common.api.PageResponse;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.practice.domain.PracticeMode;
import io.github.samarthshubham.tutor.practice.domain.SessionStatus;
import io.github.samarthshubham.tutor.practice.service.SessionService;
import io.github.samarthshubham.tutor.practice.service.SessionView;
import io.github.samarthshubham.tutor.practice.service.SubmitService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/practice-sessions")
@PreAuthorize("hasAnyRole('ADMIN', 'TEACHER', 'TUTOR', 'STUDENT', 'PARENT')")
public class PracticeSessionController {

  public record StartRequest(
      @NotNull UUID courseId,
      @NotNull PracticeMode mode,
      @NotNull UUID topicId,
      @Min(1) @Max(10) int questionCount) {}

  private final SessionService service;

  private final SubmitService submissions;

  public PracticeSessionController(SessionService service, SubmitService submissions) {
    this.submissions = submissions;
    this.service = service;
  }

  @PostMapping("/{id}/submit")
  @PreAuthorize("hasRole('STUDENT')")
  @ResponseStatus(HttpStatus.ACCEPTED)
  @Operation(summary = "Submit every remaining draft in a practice session")
  public SessionView submit(CurrentUser user, @PathVariable UUID id) {
    return submissions.submitSession(user, id);
  }

  @PostMapping
  @PreAuthorize("hasRole('STUDENT')")
  @ResponseStatus(HttpStatus.CREATED)
  @Operation(summary = "Start a practice session")
  public SessionView start(CurrentUser user, @Valid @RequestBody StartRequest request) {
    return service.start(
        user, request.courseId(), request.mode(), request.topicId(), request.questionCount());
  }

  @GetMapping
  @Operation(summary = "List practice sessions visible to the caller")
  public PageResponse<SessionView> list(
      CurrentUser user,
      @RequestParam(required = false) UUID studentId,
      @RequestParam(required = false) SessionStatus status,
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return service.list(user, studentId, status, page, size);
  }

  @GetMapping("/{id}")
  @Operation(summary = "Read a practice session with its items and attempts")
  public SessionView get(CurrentUser user, @PathVariable UUID id) {
    return service.get(user, id);
  }
}
