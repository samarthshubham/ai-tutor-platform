package io.github.samarthshubham.tutor.practice.domain;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
public class PracticeSession {

  @Id private UUID id;
  private UUID studentId;
  private UUID courseId;

  @Enumerated(EnumType.STRING)
  private PracticeMode mode;

  private String title;

  @Enumerated(EnumType.STRING)
  private SessionStatus status;

  private UUID assignedBy;
  private Instant dueAt;
  private BigDecimal averageScore;
  private Instant createdAt;
  private Instant completedAt;

  protected PracticeSession() {}

  public PracticeSession(
      UUID studentId,
      UUID courseId,
      PracticeMode mode,
      String title,
      UUID assignedBy,
      Instant dueAt,
      Instant now) {
    this.id = UUID.randomUUID();
    this.studentId = studentId;
    this.courseId = courseId;
    this.mode = mode;
    this.title = title;
    this.status = SessionStatus.IN_PROGRESS;
    this.assignedBy = assignedBy;
    this.dueAt = dueAt;
    this.createdAt = now;
  }

  public UUID getId() {
    return id;
  }

  public UUID getStudentId() {
    return studentId;
  }

  public UUID getCourseId() {
    return courseId;
  }

  public PracticeMode getMode() {
    return mode;
  }

  public String getTitle() {
    return title;
  }

  public SessionStatus getStatus() {
    return status;
  }

  public UUID getAssignedBy() {
    return assignedBy;
  }

  public Instant getDueAt() {
    return dueAt;
  }

  public BigDecimal getAverageScore() {
    return averageScore;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }

  public Instant getCompletedAt() {
    return completedAt;
  }
}
