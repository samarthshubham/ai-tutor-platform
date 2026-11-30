package io.github.samarthshubham.tutor.practice.api;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record TopicGrade(
    UUID attemptId, BigDecimal score, Instant firstGradedAt, Instant effectiveGradedAt) {}
