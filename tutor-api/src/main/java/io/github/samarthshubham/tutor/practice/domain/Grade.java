package io.github.samarthshubham.tutor.practice.domain;

import io.github.samarthshubham.tutor.ai.api.CriterionScore;
import io.github.samarthshubham.tutor.ai.api.GradingResult;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.ManyToOne;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
public class Grade {
  @Id private UUID id;

  @ManyToOne(fetch = FetchType.LAZY)
  private Attempt attempt;

  @Enumerated(EnumType.STRING)
  private GradeSource source;

  private BigDecimal score;
  private String feedback;

  @JdbcTypeCode(SqlTypes.JSON)
  private List<CriterionScore> perCriterion;

  @JdbcTypeCode(SqlTypes.JSON)
  private List<String> misconceptions;

  private UUID graderId;
  private String promptVersion;
  private String model;
  private Instant createdAt;

  protected Grade() {}

  private Grade(Attempt attempt, GradeSource source, BigDecimal score, Instant now) {
    this.id = UUID.randomUUID();
    this.attempt = attempt;
    this.source = source;
    this.score = score.setScale(2, RoundingMode.HALF_UP);
    this.createdAt = now;
  }

  public static Grade automatic(Attempt attempt, boolean correct, Instant now) {
    return new Grade(attempt, GradeSource.AUTO, BigDecimal.valueOf(correct ? 100 : 0), now);
  }

  public static Grade fromResult(Attempt attempt, GradingResult result, Instant now) {
    var grade = new Grade(attempt, GradeSource.AI, BigDecimal.valueOf(result.score()), now);
    grade.feedback = result.feedback();
    grade.perCriterion = result.perCriterion();
    grade.misconceptions = result.misconceptions();
    grade.promptVersion = result.promptVersion();
    grade.model = result.model();
    return grade;
  }

  public static Grade human(
      Attempt attempt, BigDecimal score, String feedback, UUID graderId, Instant now) {
    var grade = new Grade(attempt, GradeSource.HUMAN, score, now);
    grade.feedback = feedback;
    grade.graderId = graderId;
    return grade;
  }

  public UUID getGraderId() {
    return graderId;
  }

  public UUID getId() {
    return id;
  }

  public GradeSource getSource() {
    return source;
  }

  public BigDecimal getScore() {
    return score;
  }

  public String getFeedback() {
    return feedback;
  }

  public List<CriterionScore> getPerCriterion() {
    return perCriterion;
  }

  public List<String> getMisconceptions() {
    return misconceptions;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }
}
