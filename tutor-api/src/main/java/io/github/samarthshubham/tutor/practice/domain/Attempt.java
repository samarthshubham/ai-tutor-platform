package io.github.samarthshubham.tutor.practice.domain;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;

@Entity
public class Attempt {

  @Id private UUID id;
  private UUID sessionId;
  private UUID questionId;
  private UUID studentId;

  @Enumerated(EnumType.STRING)
  private AttemptStatus status;

  private String draftText;
  private String answerText;
  private Integer selectedOption;
  private Instant draftSavedAt;
  private Instant submittedAt;
  private Instant createdAt;
  @Version private long version;

  protected Attempt() {}

  public Attempt(UUID sessionId, UUID questionId, UUID studentId, Instant now) {
    this.id = UUID.randomUUID();
    this.sessionId = sessionId;
    this.questionId = questionId;
    this.studentId = studentId;
    this.status = AttemptStatus.DRAFT;
    this.draftText = "";
    this.createdAt = now;
  }

  public UUID getId() {
    return id;
  }

  public UUID getSessionId() {
    return sessionId;
  }

  public UUID getQuestionId() {
    return questionId;
  }

  public UUID getStudentId() {
    return studentId;
  }

  public AttemptStatus getStatus() {
    return status;
  }

  public String getDraftText() {
    return draftText;
  }

  public String getAnswerText() {
    return answerText;
  }

  public Integer getSelectedOption() {
    return selectedOption;
  }

  public Instant getDraftSavedAt() {
    return draftSavedAt;
  }

  public Instant getSubmittedAt() {
    return submittedAt;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }
}
