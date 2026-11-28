package io.github.samarthshubham.tutor.practice.domain;

import io.github.samarthshubham.tutor.ai.api.QuestionType;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "generation_job")
public class GenerationJob {

  @Id private UUID id;
  private UUID requestedBy;
  private UUID courseId;
  private UUID lessonId;
  private UUID topicId;

  @Enumerated(EnumType.STRING)
  private QuestionType type;

  private int difficulty;
  private int count;

  @Enumerated(EnumType.STRING)
  private GenerationStatus status;

  private int createdCount;
  private int skippedDuplicates;
  private String error;
  private Instant createdAt;
  private Instant startedAt;
  private Instant finishedAt;

  protected GenerationJob() {}

  public GenerationJob(
      UUID requestedBy,
      UUID courseId,
      UUID lessonId,
      UUID topicId,
      QuestionType type,
      int difficulty,
      int count,
      Instant now) {
    this.id = UUID.randomUUID();
    this.requestedBy = requestedBy;
    this.courseId = courseId;
    this.lessonId = lessonId;
    this.topicId = topicId;
    this.type = type;
    this.difficulty = difficulty;
    this.count = count;
    this.status = GenerationStatus.PENDING;
    this.createdAt = now;
  }

  public void start(Instant now) {
    status = GenerationStatus.RUNNING;
    startedAt = now;
  }

  public void complete(int createdCount, int skippedDuplicates, Instant now) {
    this.createdCount = createdCount;
    this.skippedDuplicates = skippedDuplicates;
    status = GenerationStatus.DONE;
    finishedAt = now;
  }

  public void fail(String message, Instant now) {
    status = GenerationStatus.FAILED;
    error = message;
    finishedAt = now;
  }

  public UUID getId() {
    return id;
  }

  public UUID getRequestedBy() {
    return requestedBy;
  }

  public UUID getCourseId() {
    return courseId;
  }

  public UUID getLessonId() {
    return lessonId;
  }

  public UUID getTopicId() {
    return topicId;
  }

  public QuestionType getType() {
    return type;
  }

  public int getDifficulty() {
    return difficulty;
  }

  public int getCount() {
    return count;
  }

  public GenerationStatus getStatus() {
    return status;
  }

  public int getCreatedCount() {
    return createdCount;
  }

  public int getSkippedDuplicates() {
    return skippedDuplicates;
  }

  public String getError() {
    return error;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }

  public Instant getFinishedAt() {
    return finishedAt;
  }
}
