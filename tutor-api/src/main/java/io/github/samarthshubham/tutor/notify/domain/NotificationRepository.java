package io.github.samarthshubham.tutor.notify.domain;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface NotificationRepository extends JpaRepository<Notification, UUID> {
  @Query(
      """
      select n from Notification n where n.userId = :userId
        and (:unread is null
          or (:unread = true and n.readAt is null)
          or (:unread = false and n.readAt is not null))
      """)
  Page<Notification> inbox(UUID userId, Boolean unread, Pageable pageable);

  long countByUserIdAndReadAtIsNull(UUID userId);

  @Modifying
  @Query(
      """
      update Notification n set n.readAt = coalesce(n.readAt, :now)
      where n.id = :id and n.userId = :userId
      """)
  int markRead(UUID id, UUID userId, Instant now);

  @Modifying
  @Query("update Notification n set n.readAt = :now where n.userId = :userId and n.readAt is null")
  void markAllRead(UUID userId, Instant now);

  @Modifying
  @Query(
      value =
          """
          insert into notification (id, user_id, type, title, body, link, dedupe_key, created_at)
          values (:id, :userId, :type, :title, :body, :link, :dedupeKey, :now)
          on conflict (user_id, dedupe_key) do nothing
          """,
      nativeQuery = true)
  int insert(
      UUID id,
      UUID userId,
      String type,
      String title,
      String body,
      String link,
      String dedupeKey,
      Instant now);

  @Query(
      value =
          """
          select * from notification
          where id = :id and emailed_at is null
          for no key update skip locked
          """,
      nativeQuery = true)
  Optional<Notification> lockPendingEmail(UUID id);

  @Query(
      value =
          """
          select n.id from notification n
          left join notification_preference p on p.user_id = n.user_id
          where n.emailed_at is null and n.created_at > :cutoff
            and coalesce(p.email_enabled, true)
            and not coalesce(jsonb_exists(p.muted_types, n.type), false)
          order by n.created_at
          """,
      nativeQuery = true)
  List<UUID> pendingEmailIds(Instant cutoff);
}
