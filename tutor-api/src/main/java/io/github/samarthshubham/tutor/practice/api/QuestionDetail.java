package io.github.samarthshubham.tutor.practice.api;

import io.github.samarthshubham.tutor.ai.api.QuestionType;
import io.github.samarthshubham.tutor.ai.api.RubricItem;
import java.util.List;
import java.util.UUID;

public record QuestionDetail(
    UUID id,
    UUID courseId,
    UUID topicId,
    QuestionType type,
    int difficulty,
    String stem,
    List<String> options,
    Integer correctOption,
    String referenceAnswer,
    List<RubricItem> rubric,
    boolean aiGenerated,
    boolean approved) {}
