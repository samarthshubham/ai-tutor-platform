package io.github.samarthshubham.tutor.practice.web;

import io.github.samarthshubham.tutor.ai.api.AiRateLimiter;
import io.github.samarthshubham.tutor.ai.api.QuestionType;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.practice.service.GenerationJobService;
import io.github.samarthshubham.tutor.practice.service.GenerationJobView;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.util.List;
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
@RequestMapping("/api/question-generation-jobs")
@PreAuthorize("hasAnyRole('TEACHER', 'ADMIN')")
public class GenerationJobController {

  public record StartRequest(
      @NotNull UUID lessonId,
      @NotNull UUID topicId,
      @NotNull QuestionType type,
      @Min(1) @Max(5) int difficulty,
      @Min(1) @Max(10) int count) {}

  private final GenerationJobService service;
  private final AiRateLimiter rateLimiter;

  public GenerationJobController(GenerationJobService service, AiRateLimiter rateLimiter) {
    this.rateLimiter = rateLimiter;
    this.service = service;
  }

  @PostMapping
  @PreAuthorize("hasRole('TEACHER')")
  @ResponseStatus(HttpStatus.ACCEPTED)
  @Operation(summary = "Start a question generation job")
  public GenerationJobView start(CurrentUser user, @Valid @RequestBody StartRequest request) {
    rateLimiter.check(user.id());
    return service.start(
        user,
        request.lessonId(),
        request.topicId(),
        request.type(),
        request.difficulty(),
        request.count());
  }

  @GetMapping("/{id}")
  @Operation(summary = "Read the state of a question generation job")
  public GenerationJobView get(CurrentUser user, @PathVariable UUID id) {
    return service.get(user, id);
  }

  @GetMapping
  @Operation(summary = "List recent question generation jobs")
  public List<GenerationJobView> recent(
      CurrentUser user, @RequestParam(required = false) UUID courseId) {
    return service.recent(user, courseId);
  }
}
