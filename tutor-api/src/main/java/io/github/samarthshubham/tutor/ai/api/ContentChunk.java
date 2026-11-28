package io.github.samarthshubham.tutor.ai.api;

import java.util.UUID;

public record ContentChunk(
    UUID chunkId, UUID lessonId, String lessonTitle, UUID topicId, String text, double score) {}
