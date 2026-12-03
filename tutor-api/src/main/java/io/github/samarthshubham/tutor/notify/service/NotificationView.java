package io.github.samarthshubham.tutor.notify.service;

import io.github.samarthshubham.tutor.notify.domain.Notification;
import java.time.Instant;
import java.util.UUID;

public record NotificationView(
    UUID id,
    String type,
    String title,
    String body,
    String link,
    Instant readAt,
    Instant createdAt) {
  static NotificationView from(Notification row) {
    return new NotificationView(
        row.getId(),
        row.getType().name(),
        row.getTitle(),
        row.getBody(),
        row.getLink(),
        row.getReadAt(),
        row.getCreatedAt());
  }
}
