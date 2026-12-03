package io.github.samarthshubham.tutor.notify.domain;

import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import java.time.Instant;
import java.util.UUID;

@Entity
public class Notification {
  @Id private UUID id;
  private UUID userId;

  @Enumerated(EnumType.STRING)
  private NotificationType type;

  private String title;
  private String body;
  private String link;
  private String dedupeKey;
  private Instant readAt;
  private Instant emailedAt;
  private Instant createdAt;

  protected Notification() {}

  public UUID getId() {
    return id;
  }

  public UUID getUserId() {
    return userId;
  }

  public void markEmailed(Instant now) {
    emailedAt = now;
  }

  public NotificationType getType() {
    return type;
  }

  public String getTitle() {
    return title;
  }

  public String getBody() {
    return body;
  }

  public String getLink() {
    return link;
  }

  public Instant getReadAt() {
    return readAt;
  }

  public Instant getCreatedAt() {
    return createdAt;
  }
}
