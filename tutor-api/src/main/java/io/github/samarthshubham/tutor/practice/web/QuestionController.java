package io.github.samarthshubham.tutor.practice.web;

import io.github.samarthshubham.tutor.ai.api.QuestionType;
import io.github.samarthshubham.tutor.common.api.PageResponse;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.practice.domain.QuestionSource;
import io.github.samarthshubham.tutor.practice.domain.QuestionStatus;
import io.github.samarthshubham.tutor.practice.service.QuestionContent;
import io.github.samarthshubham.tutor.practice.service.QuestionService;
import io.github.samarthshubham.tutor.practice.service.QuestionView;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/questions")
@PreAuthorize("hasAnyRole('ADMIN', 'TEACHER', 'TUTOR')")
public class QuestionController {

  public record RejectRequest(@NotBlank @Size(max = 500) String reason) {}

  private final QuestionService service;

  public QuestionController(QuestionService service) {
    this.service = service;
  }

  @GetMapping
  @Operation(summary = "List questions visible to the caller")
  public PageResponse<QuestionView> list(
      CurrentUser user,
      @RequestParam(required = false) UUID courseId,
      @RequestParam(required = false) UUID topicId,
      @RequestParam(required = false) QuestionStatus status,
      @RequestParam(required = false) QuestionType type,
      @RequestParam(required = false) QuestionSource source,
      @RequestParam(required = false) UUID generationJobId,
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return service.list(user, courseId, topicId, status, type, source, generationJobId, page, size);
  }

  @GetMapping("/{id}")
  @Operation(summary = "Read a question with its answer and rubric")
  public QuestionView get(CurrentUser user, @PathVariable UUID id) {
    return service.get(user, id);
  }

  @PostMapping
  @PreAuthorize("hasRole('TEACHER')")
  @ResponseStatus(HttpStatus.CREATED)
  @Operation(summary = "Create an approved manual question")
  public QuestionView create(CurrentUser user, @Valid @RequestBody QuestionContent input) {
    return service.create(user, input);
  }

  @PutMapping("/{id}")
  @PreAuthorize("hasRole('TEACHER')")
  @Operation(summary = "Edit a draft or approved question")
  public QuestionView edit(
      CurrentUser user, @PathVariable UUID id, @Valid @RequestBody QuestionContent input) {
    return service.edit(user, id, input);
  }

  @PostMapping("/{id}/approve")
  @PreAuthorize("hasRole('TEACHER')")
  @Operation(summary = "Approve a draft question")
  public QuestionView approve(CurrentUser user, @PathVariable UUID id) {
    return service.review(user, id, QuestionStatus.APPROVED, null);
  }

  @PostMapping("/{id}/reject")
  @PreAuthorize("hasRole('TEACHER')")
  @Operation(summary = "Reject a draft question with a reason")
  public QuestionView reject(
      CurrentUser user, @PathVariable UUID id, @Valid @RequestBody RejectRequest request) {
    return service.review(user, id, QuestionStatus.REJECTED, request.reason().strip());
  }

  @PostMapping("/{id}/retire")
  @PreAuthorize("hasRole('TEACHER')")
  @Operation(summary = "Retire an approved question")
  public QuestionView retire(CurrentUser user, @PathVariable UUID id) {
    return service.review(user, id, QuestionStatus.RETIRED, null);
  }
}
