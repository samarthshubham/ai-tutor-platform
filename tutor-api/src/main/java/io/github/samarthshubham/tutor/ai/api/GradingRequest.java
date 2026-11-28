package io.github.samarthshubham.tutor.ai.api;

import java.util.List;
import java.util.UUID;

public record GradingRequest(
    UUID userId,
    UUID courseId,
    UUID lessonId,
    String questionStem,
    String referenceAnswer,
    List<RubricItem> rubric,
    String studentAnswer) {}
