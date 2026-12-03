package io.github.samarthshubham.tutor.ai.web;

import io.github.samarthshubham.tutor.ai.api.AiFeature;
import io.github.samarthshubham.tutor.ai.log.AiCallLog;
import io.github.samarthshubham.tutor.ai.log.AiCallLogRepository;
import io.github.samarthshubham.tutor.ai.log.AiCallOutcome;
import io.github.samarthshubham.tutor.common.api.PageResponse;
import io.github.samarthshubham.tutor.common.api.ValidationException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
class AiUsageService {
  private static final Sort NEWEST_FIRST = Sort.by(Sort.Direction.DESC, "createdAt", "id");
  private final AiCallLogRepository repository;
  private final Clock clock;

  AiUsageService(AiCallLogRepository repository, Clock clock) {
    this.repository = repository;
    this.clock = clock;
  }

  List<AiUsageResponse> usage(Instant from, Instant to) {
    var end = to == null ? clock.instant() : to;
    var start = from == null ? end.minus(Duration.ofDays(7)) : from;
    if (start.isAfter(end)) {
      throw new ValidationException(
          "Invalid date range", Map.of("from", "Must be on or before to"));
    }
    return repository.usage(start, end).stream()
        .map(row ->
            new AiUsageResponse(
                AiFeature.valueOf(row.feature()),
                row.calls(),
                row.failures(),
                row.promptTokens(),
                row.completionTokens(),
                row.p50LatencyMs(),
                row.p95LatencyMs()))
        .toList();
  }

  PageResponse<AiCallResponse> calls(AiFeature feature, AiCallOutcome outcome, int page, int size) {
    return PageResponse.from(
        repository
            .findCalls(feature, outcome, PageRequest.of(page, size, NEWEST_FIRST))
            .map(AiUsageService::response));
  }

  private static AiCallResponse response(AiCallLog row) {
    return new AiCallResponse(
        row.getId(),
        row.getFeature(),
        row.getPromptVersion(),
        row.getProvider(),
        row.getModel(),
        row.getUserId(),
        row.getPromptTokens(),
        row.getCompletionTokens(),
        row.getLatencyMs(),
        row.getOutcome(),
        errorType(row.getError()),
        row.getCreatedAt());
  }

  private static String errorType(String description) {
    return description == null ? null : description.split(": ", 2)[0];
  }
}
