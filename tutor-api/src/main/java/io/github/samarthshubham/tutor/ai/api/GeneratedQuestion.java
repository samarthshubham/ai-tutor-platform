package io.github.samarthshubham.tutor.ai.api;

import java.util.List;
import java.util.UUID;

public record GeneratedQuestion(
    String stem,
    QuestionType type,
    List<String> options,
    Integer correctOption,
    String referenceAnswer,
    List<RubricItem> rubric,
    List<UUID> sourceChunkIds) {}
