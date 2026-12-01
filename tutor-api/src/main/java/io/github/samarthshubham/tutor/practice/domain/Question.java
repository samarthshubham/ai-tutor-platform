package io.github.samarthshubham.tutor.practice.domain;

import io.github.samarthshubham.tutor.ai.api.GeneratedQuestion;
import io.github.samarthshubham.tutor.ai.api.GenerationRequest;
import io.github.samarthshubham.tutor.ai.api.GenerationResult;
import io.github.samarthshubham.tutor.ai.api.QuestionType;
import io.github.samarthshubham.tutor.ai.api.RubricItem;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.ColumnTransformer;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
public class Question {

  @Id private UUID id;
  private UUID courseId;
  private UUID topicId;
  private UUID lessonId;
  private UUID generationJobId;

  @Enumerated(EnumType.STRING)
  private QuestionType type;

  private int difficulty;
  private String stem;

  @JdbcTypeCode(SqlTypes.JSON)
  private List<String> options;

  private Integer correctOption;
  private String referenceAnswer;

  @JdbcTypeCode(SqlTypes.JSON)
  private List<RubricItem> rubric;

  @Enumerated(EnumType.STRING)
  private QuestionSource source;

  @Enumerated(EnumType.STRING)
  private QuestionStatus status;

  private String promptVersion;
  private String model;

  @JdbcTypeCode(SqlTypes.JSON)
  private List<UUID> sourceChunkIds;

  @Column(columnDefinition = "vector(768)")
  @ColumnTransformer(read = "cast(stem_embedding as text)", write = "cast(? as vector)")
  private String stemEmbedding;

  private String rejectReason;
  private UUID createdBy;
  private UUID reviewedBy;
  private Instant createdAt;
  private Instant updatedAt;
  @Version private long version;

  protected Question() {}

  private Question(
      UUID courseId,
      UUID topicId,
      UUID lessonId,
      UUID createdBy,
      QuestionSource source,
      QuestionStatus status,
      Instant now) {
    this.id = UUID.randomUUID();
    this.courseId = courseId;
    this.topicId = topicId;
    this.lessonId = lessonId;
    this.createdBy = createdBy;
    this.source = source;
    this.status = status;
    this.createdAt = now;
    this.updatedAt = now;
  }

  public static Question manual(
      UUID courseId,
      UUID topicId,
      UUID lessonId,
      UUID teacherId,
      int difficulty,
      GeneratedQuestion content,
      float[] embedding,
      Instant now) {
    var question =
        new Question(
            courseId,
            topicId,
            lessonId,
            teacherId,
            QuestionSource.MANUAL,
            QuestionStatus.APPROVED,
            now);
    question.setContent(content, difficulty, embedding);
    return question;
  }

  public static Question generated(
      GenerationJob job, GeneratedQuestion content, GenerationResult result, Instant now) {
    var question =
        generatedDraft(
            job.getCourseId(),
            job.getTopicId(),
            job.getLessonId(),
            job.getRequestedBy(),
            job.getDifficulty(),
            content,
            result,
            now);
    question.generationJobId = job.getId();
    return question;
  }

  public static Question adaptiveDraft(
      GenerationRequest request,
      UUID topicId,
      GeneratedQuestion content,
      GenerationResult result,
      Instant now) {
    return generatedDraft(
        request.courseId(),
        topicId,
        request.lessonId(),
        request.userId(),
        request.difficulty(),
        content,
        result,
        now);
  }

  private static Question generatedDraft(
      UUID courseId,
      UUID topicId,
      UUID lessonId,
      UUID creatorId,
      int difficulty,
      GeneratedQuestion content,
      GenerationResult result,
      Instant now) {
    var question =
        new Question(
            courseId, topicId, lessonId, creatorId, QuestionSource.AI, QuestionStatus.DRAFT, now);
    question.promptVersion = result.promptVersion();
    question.model = result.model();
    question.sourceChunkIds = content.sourceChunkIds();
    question.setContent(content, difficulty, content.stemEmbedding());
    return question;
  }

  public boolean isUnreviewedAdaptive() {
    return source == QuestionSource.AI
        && generationJobId == null
        && (status == QuestionStatus.DRAFT || status == QuestionStatus.REJECTED);
  }

  public void edit(GeneratedQuestion content, int difficulty, float[] embedding, Instant now) {
    status.requireEditable();
    setContent(content, difficulty, embedding);
    updatedAt = now;
  }

  public void review(QuestionStatus next, UUID reviewer, String reason, Instant now) {
    status.requireTransition(next);
    status = next;
    reviewedBy = reviewer;
    rejectReason = reason;
    updatedAt = now;
  }

  private void setContent(GeneratedQuestion content, int difficulty, float[] embedding) {
    type = content.type();
    this.difficulty = difficulty;
    stem = content.stem();
    options = content.options();
    correctOption = content.correctOption();
    referenceAnswer = content.referenceAnswer();
    rubric = content.rubric();
    if (embedding != null) {
      stemEmbedding = Arrays.toString(embedding);
    }
  }

  public UUID getId() {
    return id;
  }

  public UUID getCourseId() {
    return courseId;
  }

  public UUID getTopicId() {
    return topicId;
  }

  public UUID getLessonId() {
    return lessonId;
  }

  public QuestionType getType() {
    return type;
  }

  public int getDifficulty() {
    return difficulty;
  }

  public String getStem() {
    return stem;
  }

  public List<String> getOptions() {
    return options;
  }

  public Integer getCorrectOption() {
    return correctOption;
  }

  public String getReferenceAnswer() {
    return referenceAnswer;
  }

  public List<RubricItem> getRubric() {
    return rubric;
  }

  public QuestionSource getSource() {
    return source;
  }

  public QuestionStatus getStatus() {
    return status;
  }

  public String getPromptVersion() {
    return promptVersion;
  }

  public List<UUID> getSourceChunkIds() {
    return sourceChunkIds;
  }

  public String getRejectReason() {
    return rejectReason;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }

  public long getVersion() {
    return version;
  }
}
