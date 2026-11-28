package io.github.samarthshubham.tutor.practice.domain;

import jakarta.persistence.Embeddable;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import java.util.UUID;

@Entity
public class SessionItem {

  @Embeddable
  public record Id(UUID sessionId, int position) {}

  @EmbeddedId private Id id;
  private UUID questionId;

  protected SessionItem() {}

  public SessionItem(UUID sessionId, int position, UUID questionId) {
    this.id = new Id(sessionId, position);
    this.questionId = questionId;
  }
}
