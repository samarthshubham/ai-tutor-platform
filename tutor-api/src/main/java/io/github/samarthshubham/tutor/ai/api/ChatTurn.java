package io.github.samarthshubham.tutor.ai.api;

import java.util.List;
import java.util.UUID;

public record ChatTurn(
    UUID conversationId,
    UUID studentId,
    UUID courseId,
    String text,
    List<ProtectedQuestion> openQuestions,
    String courseTitle) {

  public record ProtectedQuestion(String stem, String referenceAnswer, QuestionType type) {}
}
