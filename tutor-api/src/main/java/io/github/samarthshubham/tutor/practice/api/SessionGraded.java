package io.github.samarthshubham.tutor.practice.api;

import java.math.BigDecimal;
import java.util.UUID;

public record SessionGraded(
    UUID sessionId, UUID studentId, UUID courseId, BigDecimal averageScore) {}
