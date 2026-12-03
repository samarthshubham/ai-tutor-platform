package io.github.samarthshubham.tutor.ai.web;

import io.github.samarthshubham.tutor.ai.api.AiFeature;
import io.github.samarthshubham.tutor.ai.api.AiRateLimiter;
import io.github.samarthshubham.tutor.ai.log.AiCallOutcome;
import io.github.samarthshubham.tutor.common.api.CurrentUserId;
import io.github.samarthshubham.tutor.common.api.ErrorResponse;
import io.github.samarthshubham.tutor.common.api.PageResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.time.Instant;
import java.util.List;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/ai")
@PreAuthorize("hasRole('ADMIN')")
public class AiOpsController {

  private final AiOpsService service;

  private final AiUsageService usage;
  private final AiRateLimiter rateLimiter;
  private final CurrentUserId currentUser;

  AiOpsController(
      AiOpsService service,
      AiUsageService usage,
      AiRateLimiter rateLimiter,
      CurrentUserId currentUser) {
    this.service = service;
    this.usage = usage;
    this.rateLimiter = rateLimiter;
    this.currentUser = currentUser;
  }

  @GetMapping("/usage")
  @Operation(summary = "Summarize model calls by feature for a date range")
  public List<AiUsageResponse> usage(
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
          Instant from,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
          Instant to) {
    return usage.usage(from, to);
  }

  @GetMapping("/calls")
  @Operation(summary = "List recent model calls")
  public PageResponse<AiCallResponse> calls(
      @RequestParam(required = false) AiFeature feature,
      @RequestParam(required = false) AiCallOutcome outcome,
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return usage.calls(feature, outcome, page, size);
  }

  @GetMapping("/ping")
  @Operation(summary = "Make one tiny model call to prove the provider works")
  @ApiResponse(responseCode = "200", description = "The model replied")
  @ApiResponse(
      responseCode = "403",
      description = "The caller is not an admin",
      content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
  @ApiResponse(
      responseCode = "503",
      description = "The model timed out or could not be reached",
      content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
  public PingResponse ping() {
    rateLimiter.check(currentUser.currentUserId());
    return service.ping();
  }

  @PostMapping("/embedding")
  @Operation(summary = "Embed a text to prove the embedding model works")
  @ApiResponse(responseCode = "200", description = "The text was embedded")
  @ApiResponse(
      responseCode = "400",
      description = "The text is blank or too long",
      content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
  @ApiResponse(
      responseCode = "403",
      description = "The caller is not an admin",
      content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
  @ApiResponse(
      responseCode = "503",
      description = "The model timed out or could not be reached",
      content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
  public EmbeddingCheckResponse embedding(@Valid @RequestBody EmbeddingCheckRequest request) {
    return service.embed(request.text());
  }
}
