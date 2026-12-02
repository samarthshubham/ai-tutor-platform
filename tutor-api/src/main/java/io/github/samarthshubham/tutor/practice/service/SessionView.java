package io.github.samarthshubham.tutor.practice.service;

import com.fasterxml.jackson.annotation.JsonInclude;
import io.github.samarthshubham.tutor.ai.api.CriterionScore;
import io.github.samarthshubham.tutor.ai.api.QuestionType;
import io.github.samarthshubham.tutor.ai.api.RubricItem;
import io.github.samarthshubham.tutor.practice.domain.AttemptStatus;
import io.github.samarthshubham.tutor.practice.domain.Grade;
import io.github.samarthshubham.tutor.practice.domain.GradeSource;
import io.github.samarthshubham.tutor.practice.domain.PracticeMode;
import io.github.samarthshubham.tutor.practice.domain.SessionStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record SessionView(
    UUID id,
    UUID studentId,
    UUID courseId,
    PracticeMode mode,
    String title,
    SessionStatus status,
    UUID assignedBy,
    Instant dueAt,
    Instant createdAt,
    Instant completedAt,
    BigDecimal averageScore,
    List<ItemView> items) {

  public record ItemView(int position, QuestionView question, AttemptView attempt) {}

  public record QuestionView(
      UUID id,
      QuestionType type,
      int difficulty,
      String stem,
      List<String> options,
      UUID topicId,
      boolean aiGenerated,
      boolean awaitingReview,
      @JsonInclude(JsonInclude.Include.NON_NULL) String referenceAnswer,
      @JsonInclude(JsonInclude.Include.NON_NULL) List<RubricItem> rubric,
      @JsonInclude(JsonInclude.Include.NON_NULL) Integer correctOption) {}

  public record AttemptView(
      UUID id,
      AttemptStatus status,
      String draftText,
      String answerText,
      Integer selectedOption,
      Instant draftSavedAt,
      Instant submittedAt,
      GradeView grade,
      @JsonInclude(JsonInclude.Include.NON_NULL) List<GradeView> grades) {}

  public record GradeView(
      UUID id,
      GradeSource source,
      BigDecimal score,
      String feedback,
      List<CriterionScore> perCriterion,
      List<String> misconceptions,
      Instant gradedAt,
      String graderName) {
    static GradeView from(Grade grade, String graderName) {
      return new GradeView(
          grade.getId(),
          grade.getSource(),
          grade.getScore(),
          grade.getFeedback(),
          grade.getPerCriterion(),
          grade.getMisconceptions(),
          grade.getCreatedAt(),
          graderName);
    }
  }
}
