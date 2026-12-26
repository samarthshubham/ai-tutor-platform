package io.github.samarthshubham.tutor.practice.web;

import io.github.samarthshubham.tutor.common.api.PageResponse;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.practice.domain.PracticeMode;
import io.github.samarthshubham.tutor.practice.domain.SessionStatus;
import io.github.samarthshubham.tutor.practice.service.AdaptiveSessionService;
import io.github.samarthshubham.tutor.practice.service.PracticeDeletion;
import io.github.samarthshubham.tutor.practice.service.SessionEventPublisher;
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
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequestMapping("/api/practice-sessions")
@PreAuthorize("hasAnyRole('ADMIN', 'TEACHER', 'TUTOR', 'STUDENT', 'PARENT')")
public class PracticeSessionController {

  public record StartRequest(
      @NotNull UUID courseId,
      @NotNull PracticeMode mode,
      UUID topicId,
      @Min(1) @Max(10) int questionCount) {}

  private final SessionService service;

  private final AdaptiveSessionService adaptive;

  private final SubmitService submissions;

  private final SessionEventPublisher events;

  private final PracticeDeletion deletion;

  public PracticeSessionController(
      SessionService service,
      AdaptiveSessionService adaptive,
      SubmitService submissions,
      SessionEventPublisher events,
      PracticeDeletion deletion) {
    this.deletion = deletion;
    this.adaptive = adaptive;
    this.events = events;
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
    if (request.mode() == PracticeMode.ADAPTIVE) {
      return adaptive.start(user, request.courseId(), request.topicId(), request.questionCount());
    }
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

  @GetMapping(value = "/{id}/events", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
  @Operation(summary = "Stream grades for the student's practice session")
  public SseEmitter events(CurrentUser user, @PathVariable UUID id) {
    return events.open(user, id);
  }

  @GetMapping("/{id}")
  @Operation(summary = "Read a practice session with its items and attempts")
  public SessionView get(CurrentUser user, @PathVariable UUID id) {
    return service.get(user, id);
  }

  @DeleteMapping("/{id}")
  @PreAuthorize("hasRole('ADMIN')")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Operation(summary = "Delete a practice session with its attempts and grades")
  public void delete(CurrentUser user, @PathVariable UUID id) {
    deletion.deleteSession(user, id);
  }
}
