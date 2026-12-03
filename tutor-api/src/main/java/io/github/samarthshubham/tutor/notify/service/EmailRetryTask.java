package io.github.samarthshubham.tutor.notify.service;

import io.github.samarthshubham.tutor.notify.domain.NotificationRepository;
import java.time.Clock;
import java.time.Duration;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
class EmailRetryTask {
  private final NotificationRepository notifications;
  private final EmailNotifier email;
  private final Clock clock;

  EmailRetryTask(NotificationRepository notifications, EmailNotifier email, Clock clock) {
    this.notifications = notifications;
    this.email = email;
    this.clock = clock;
  }

  @Scheduled(fixedDelayString = "PT5M", initialDelayString = "PT5M")
  public void retry() {
    if (email.configured()) {
      notifications
          .pendingEmailIds(clock.instant().minus(Duration.ofHours(1)))
          .forEach(email::send);
    }
  }
}
