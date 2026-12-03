package io.github.samarthshubham.tutor.ai.web;

import io.github.samarthshubham.tutor.ai.api.AiFeature;

public record AiUsageResponse(
    AiFeature feature,
    long calls,
    long failures,
    long promptTokens,
    long completionTokens,
    long p50LatencyMs,
    long p95LatencyMs) {}
