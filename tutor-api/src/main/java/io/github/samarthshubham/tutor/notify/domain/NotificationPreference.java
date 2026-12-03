package io.github.samarthshubham.tutor.notify.domain;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import java.util.List;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
public class NotificationPreference {
  @Id private UUID userId;
  private boolean emailEnabled;

  @JdbcTypeCode(SqlTypes.JSON)
  private List<NotificationType> mutedTypes;

  protected NotificationPreference() {}

  public boolean isEmailEnabled() {
    return emailEnabled;
  }

  public List<NotificationType> getMutedTypes() {
    return mutedTypes;
  }
}
