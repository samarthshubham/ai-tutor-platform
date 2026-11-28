package io.github.samarthshubham.tutor.practice.api;

import java.math.BigDecimal;
import java.util.UUID;

public record AttemptGraded(
    UUID attemptId,
    UUID sessionId,
    UUID studentId,
    UUID topicId,
    BigDecimal score,
    String source) {}
