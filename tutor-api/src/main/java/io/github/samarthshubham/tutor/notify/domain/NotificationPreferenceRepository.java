package io.github.samarthshubham.tutor.notify.domain;

import java.time.Instant;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface NotificationPreferenceRepository
    extends JpaRepository<NotificationPreference, UUID> {

  @Modifying
  @Query(
      value =
          """
          insert into notification_preference (user_id, email_enabled, muted_types, created_at, updated_at)
          values (:userId, :emailEnabled, cast(:mutedTypes as jsonb), :now, :now)
          on conflict (user_id) do update
          set email_enabled = excluded.email_enabled, muted_types = excluded.muted_types,
            updated_at = excluded.updated_at
          """,
      nativeQuery = true)
  void upsert(UUID userId, boolean emailEnabled, String mutedTypes, Instant now);
}
