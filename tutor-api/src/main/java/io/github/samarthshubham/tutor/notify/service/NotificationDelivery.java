package io.github.samarthshubham.tutor.notify.service;

import io.github.samarthshubham.tutor.notify.domain.NotificationRepository;
import io.github.samarthshubham.tutor.notify.domain.NotificationType;
import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class NotificationDelivery {
  private final NotificationRepository notifications;
  private final PreferenceService preferences;
  private final Clock clock;

  NotificationDelivery(
      NotificationRepository notifications, PreferenceService preferences, Clock clock) {
    this.notifications = notifications;
    this.preferences = preferences;
    this.clock = clock;
  }

  @Transactional
  public List<UUID> send(
      NotificationType type, UUID subjectId, Map<UUID, NotificationTemplates.Text> recipients) {
    var now = clock.instant();
    String dedupeKey = type.name() + ":" + subjectId;
    var inserted = new ArrayList<UUID>();
    recipients.entrySet().stream()
        .sorted(Map.Entry.comparingByKey())
        .filter(entry -> !preferences.get(entry.getKey()).mutedTypes().contains(type))
        .forEach(entry -> {
          var text = entry.getValue();
          UUID id = UUID.randomUUID();
          int rows =
              notifications.insert(
                  id,
                  entry.getKey(),
                  type.name(),
                  text.title(),
                  text.body(),
                  text.link(),
                  dedupeKey,
                  now);
          if (rows == 1) {
            inserted.add(id);
          }
        });
    return inserted;
  }
}
