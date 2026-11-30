package io.github.samarthshubham.tutor.practice.domain;

import io.github.samarthshubham.tutor.common.api.ConflictException;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.BatchSize;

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

  @OneToMany(mappedBy = "attempt")
  @OrderBy("createdAt DESC, id DESC")
  @BatchSize(size = 100)
  private List<Grade> grades = new ArrayList<>();

  public List<Grade> getGrades() {
    return grades;
  }

  public Grade effectiveGrade() {
    if (status != AttemptStatus.GRADED || grades.isEmpty()) return null;
    return grades.stream()
        .filter(g -> g.getSource() == GradeSource.HUMAN)
        .findFirst()
        .orElse(grades.getFirst());
  }

  public void submit(String text, Integer option, Instant now) {
    if (status != AttemptStatus.DRAFT)
      throw new ConflictException("Attempt has already been submitted");
    answerText = text;
    selectedOption = option;
    submittedAt = now;
    status = AttemptStatus.GRADING;
  }

  public void retryGrading() {
    if (status != AttemptStatus.GRADING_FAILED)
      throw new ConflictException("Only a failed attempt can be regraded");
    status = AttemptStatus.GRADING;
  }

  public void recordGrade(Grade grade) {
    grades.addFirst(grade);
    status = AttemptStatus.GRADED;
  }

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
