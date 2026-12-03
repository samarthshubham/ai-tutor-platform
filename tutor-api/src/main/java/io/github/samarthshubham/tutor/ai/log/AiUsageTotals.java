package io.github.samarthshubham.tutor.ai.log;

public record AiUsageTotals(
    String feature,
    long calls,
    long failures,
    long promptTokens,
    long completionTokens,
    long p50LatencyMs,
    long p95LatencyMs) {}
