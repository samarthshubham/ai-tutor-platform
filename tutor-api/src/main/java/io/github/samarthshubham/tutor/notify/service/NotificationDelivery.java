package io.github.samarthshubham.tutor.notify.service;

import io.github.samarthshubham.tutor.notify.domain.NotificationRepository;
import io.github.samarthshubham.tutor.notify.domain.NotificationType;
import java.time.Clock;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class NotificationDelivery {
  private final NotificationRepository notifications;
  private final Clock clock;

  NotificationDelivery(NotificationRepository notifications, Clock clock) {
    this.notifications = notifications;
    this.clock = clock;
  }

  @Transactional
  public void send(
      NotificationType type, UUID subjectId, Map<UUID, NotificationTemplates.Text> recipients) {
    var now = clock.instant();
    String dedupeKey = type.name() + ":" + subjectId;
    recipients.entrySet().stream()
        .sorted(Map.Entry.comparingByKey())
        .forEach(entry -> {
          var text = entry.getValue();
          notifications.insert(
              UUID.randomUUID(),
              entry.getKey(),
              type.name(),
              text.title(),
              text.body(),
              text.link(),
              dedupeKey,
              now);
        });
  }
}
