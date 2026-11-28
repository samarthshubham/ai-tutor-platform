package io.github.samarthshubham.tutor.practice.api;

import io.github.samarthshubham.tutor.ai.api.QuestionType;
import java.util.UUID;

public record QuestionRef(UUID id, UUID topicId, QuestionType type, int difficulty) {}
