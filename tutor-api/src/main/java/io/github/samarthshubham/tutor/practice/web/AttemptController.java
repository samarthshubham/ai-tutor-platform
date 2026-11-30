package io.github.samarthshubham.tutor.practice.web;

import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.practice.service.GradeOverrideService;
import io.github.samarthshubham.tutor.practice.service.SessionService;
import io.github.samarthshubham.tutor.practice.service.SessionView;
import io.github.samarthshubham.tutor.practice.service.SubmitService;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/attempts")
public class AttemptController {

  public record DraftRequest(
      @Size(max = 10000) String draftText, @Min(0) @Max(3) Integer selectedOption) {}

  public record DraftSaved(Instant draftSavedAt) {}

  private final SessionService service;

  public record SubmitRequest(
      @Size(max = 10000) String answerText, @Min(0) @Max(3) Integer selectedOption) {}

  public record OverrideRequest(
      @NotNull @Min(0) @Max(100) BigDecimal score, @NotBlank String feedback) {}

  private final SubmitService submissions;
  private final GradeOverrideService overrides;

  public AttemptController(
      SessionService service, SubmitService submissions, GradeOverrideService overrides) {
    this.overrides = overrides;
    this.submissions = submissions;
    this.service = service;
  }

  @GetMapping("/{id}")
  @PreAuthorize("hasAnyRole('ADMIN','TEACHER','TUTOR','PARENT','STUDENT')")
  @Operation(summary = "Read an attempt and its effective grade")
  public SessionView.AttemptView get(CurrentUser user, @PathVariable UUID id) {
    return submissions.get(user, id);
  }

  @PostMapping("/{id}/submit")
  @ResponseStatus(HttpStatus.ACCEPTED)
  @PreAuthorize("hasRole('STUDENT')")
  @Operation(summary = "Submit an answer for grading")
  public SessionView.AttemptView submit(
      CurrentUser user, @PathVariable UUID id, @Valid @RequestBody SubmitRequest request) {
    return submissions.submit(user, id, request.answerText(), request.selectedOption());
  }

  @PostMapping("/{id}/grade-override")
  @PreAuthorize("hasAnyRole('TEACHER','TUTOR')")
  @Operation(summary = "Add a human grade")
  public SessionView.GradeView override(
      CurrentUser user, @PathVariable UUID id, @Valid @RequestBody OverrideRequest request) {
    return overrides.override(user, id, request.score(), request.feedback());
  }

  @PostMapping("/{id}/regrade")
  @ResponseStatus(HttpStatus.ACCEPTED)
  @PreAuthorize("hasAnyRole('ADMIN','TEACHER','TUTOR')")
  @Operation(summary = "Retry grading a failed attempt")
  public SessionView.AttemptView regrade(CurrentUser user, @PathVariable UUID id) {
    return overrides.regrade(user, id);
  }

  @PutMapping("/{id}/draft")
  @PreAuthorize("hasRole('STUDENT')")
  @Operation(summary = "Save work in progress on an attempt")
  public DraftSaved saveDraft(
      CurrentUser user, @PathVariable UUID id, @Valid @RequestBody DraftRequest request) {
    return new DraftSaved(
        service.saveDraft(user, id, request.draftText(), request.selectedOption()));
  }
}
