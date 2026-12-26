package io.github.samarthshubham.tutor.practice.api;

import java.util.List;
import java.util.UUID;

public record SessionDeleted(
    UUID sessionId, UUID studentId, List<UUID> attemptIds, List<UUID> topicIds) {}
