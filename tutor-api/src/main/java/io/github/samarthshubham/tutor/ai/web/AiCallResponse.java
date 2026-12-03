package io.github.samarthshubham.tutor.ai.web;

import io.github.samarthshubham.tutor.ai.api.AiFeature;
import io.github.samarthshubham.tutor.ai.log.AiCallOutcome;
import java.time.Instant;
import java.util.UUID;

public record AiCallResponse(
    UUID id,
    AiFeature feature,
    String promptVersion,
    String provider,
    String model,
    UUID userId,
    Integer promptTokens,
    Integer completionTokens,
    int latencyMs,
    AiCallOutcome outcome,
    String error,
    Instant createdAt) {}
