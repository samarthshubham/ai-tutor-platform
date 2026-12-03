package io.github.samarthshubham.tutor.practice.api;

import java.util.UUID;

public record PracticeAssigned(UUID sessionId, UUID studentId, UUID assignedBy, UUID courseId) {}
