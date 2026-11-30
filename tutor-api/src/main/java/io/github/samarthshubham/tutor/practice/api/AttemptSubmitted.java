package io.github.samarthshubham.tutor.practice.api;

import java.util.UUID;

public record AttemptSubmitted(UUID attemptId, UUID sessionId, UUID studentId) {}
