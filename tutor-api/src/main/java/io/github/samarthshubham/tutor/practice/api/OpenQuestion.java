package io.github.samarthshubham.tutor.practice.api;

import io.github.samarthshubham.tutor.ai.api.QuestionType;

public record OpenQuestion(String stem, String referenceAnswer, QuestionType type) {}
