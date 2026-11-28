package io.github.samarthshubham.tutor.ai.api;

import java.util.UUID;

public record GenerationRequest(
    UUID userId,
    UUID courseId,
    UUID lessonId,
    String topicName,
    QuestionType type,
    int difficulty,
    int count) {}
