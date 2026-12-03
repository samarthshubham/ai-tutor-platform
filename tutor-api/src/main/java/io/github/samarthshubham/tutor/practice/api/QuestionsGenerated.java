package io.github.samarthshubham.tutor.practice.api;

import java.util.UUID;

public record QuestionsGenerated(
    UUID jobId, UUID requestedBy, int createdCount, boolean failed, UUID topicId) {}
