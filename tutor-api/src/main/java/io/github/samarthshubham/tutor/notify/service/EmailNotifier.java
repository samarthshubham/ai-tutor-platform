package io.github.samarthshubham.tutor.notify.service;

import io.github.samarthshubham.tutor.identity.api.RelationshipQuery;
import io.github.samarthshubham.tutor.notify.domain.Notification;
import io.github.samarthshubham.tutor.notify.domain.NotificationRepository;
import java.net.URI;
import java.time.Clock;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class EmailNotifier {
  private static final Logger LOG = LoggerFactory.getLogger(EmailNotifier.class);

  private final Optional<JavaMailSender> sender;
  private final NotificationRepository notifications;
  private final PreferenceService preferences;
  private final RelationshipQuery users;
  private final Clock clock;
  private final URI webBase;

  EmailNotifier(
      Optional<JavaMailSender> sender,
      NotificationRepository notifications,
      PreferenceService preferences,
      RelationshipQuery users,
      Clock clock,
      @Value("${tutor.web.base-url}") URI webBase) {
    this.sender = sender;
    this.notifications = notifications;
    this.preferences = preferences;
    this.users = users;
    this.clock = clock;
    this.webBase = webBase;
  }

  boolean configured() {
    return sender.isPresent();
  }

  @Transactional
  public void send(UUID id) {
    sender.ifPresent(mail ->
        notifications.lockPendingEmail(id).ifPresent(notification -> send(mail, notification)));
  }

  private void send(JavaMailSender mail, Notification notification) {
    UUID userId = notification.getUserId();
    var settings = preferences.get(userId);
    if (!settings.emailEnabled() || settings.mutedTypes().contains(notification.getType())) {
      return;
    }
    users
        .findEmail(userId)
        .filter(address -> !address.isBlank())
        .ifPresent(address -> {
          var message = new SimpleMailMessage();
          message.setFrom("no-reply@tutor.local");
          message.setTo(address);
          message.setSubject(notification.getTitle());
          String link = notification.getLink();
          message.setText(
              link == null
                  ? notification.getBody()
                  : notification.getBody() + "\n\n" + webBase.resolve(link));
          try {
            mail.send(message);
            notification.markEmailed(clock.instant());
          } catch (MailException ex) {
            LOG.warn(
                "Email for notification {} failed with {}",
                notification.getId(),
                ex.getClass().getSimpleName());
          }
        });
  }
}
