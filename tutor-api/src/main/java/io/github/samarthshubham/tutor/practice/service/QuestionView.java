package io.github.samarthshubham.tutor.practice.service;

import io.github.samarthshubham.tutor.ai.api.QuestionType;
import io.github.samarthshubham.tutor.ai.api.RubricItem;
import io.github.samarthshubham.tutor.practice.domain.Question;
import io.github.samarthshubham.tutor.practice.domain.QuestionSource;
import io.github.samarthshubham.tutor.practice.domain.QuestionStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record QuestionView(
    UUID id,
    UUID courseId,
    UUID topicId,
    UUID lessonId,
    QuestionType type,
    int difficulty,
    String stem,
    List<String> options,
    Integer correctOption,
    String referenceAnswer,
    List<RubricItem> rubric,
    QuestionSource source,
    QuestionStatus status,
    String promptVersion,
    List<UUID> sourceChunkIds,
    String rejectReason,
    Instant createdAt) {

  static QuestionView from(Question question) {
    return new QuestionView(
        question.getId(),
        question.getCourseId(),
        question.getTopicId(),
        question.getLessonId(),
        question.getType(),
        question.getDifficulty(),
        question.getStem(),
        question.getOptions(),
        question.getCorrectOption(),
        question.getReferenceAnswer(),
        question.getRubric(),
        question.getSource(),
        question.getStatus(),
        question.getPromptVersion(),
        question.getSourceChunkIds(),
        question.getRejectReason(),
        question.getCreatedAt());
  }
}
