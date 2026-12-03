package io.github.samarthshubham.tutor.notify.service;

import static io.github.samarthshubham.tutor.notify.domain.NotificationType.PRACTICE_ASSIGNED;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import io.github.samarthshubham.tutor.identity.api.RelationshipQuery;
import io.github.samarthshubham.tutor.notify.domain.Notification;
import io.github.samarthshubham.tutor.notify.domain.NotificationRepository;
import java.net.URI;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

class EmailNotifierTest {
  private final UUID id = UUID.randomUUID();
  private final UUID user = UUID.randomUUID();
  private final JavaMailSender mail = mock(JavaMailSender.class);
  private final NotificationRepository notifications = mock(NotificationRepository.class);
  private final Notification notification = mock(Notification.class);
  private final PreferenceService preferences = mock(PreferenceService.class);
  private final RelationshipQuery users = mock(RelationshipQuery.class);
  private final EmailNotifier email =
      new EmailNotifier(
          Optional.of(mail),
          notifications,
          preferences,
          users,
          Clock.fixed(Instant.EPOCH, ZoneOffset.UTC),
          URI.create("http://localhost:4310"));

  @BeforeEach
  void pendingNotification() {
    when(notifications.lockPendingEmail(id)).thenReturn(Optional.of(notification));
    when(notification.getId()).thenReturn(id);
    when(notification.getUserId()).thenReturn(user);
    when(notification.getType()).thenReturn(PRACTICE_ASSIGNED);
    when(notification.getTitle()).thenReturn("Practice assigned");
    when(notification.getBody()).thenReturn("You have a new practice session.");
    when(preferences.get(user)).thenReturn(new PreferenceService.Preferences(true, List.of()));
    when(users.findEmail(user)).thenReturn(Optional.of("student@tutor.local"));
  }

  @Test
  void sendsPlainTextWithAnAbsoluteLinkAndMarksDelivery() {
    when(notification.getLink()).thenReturn("/practice/" + id);

    email.send(id);

    var message = ArgumentCaptor.forClass(SimpleMailMessage.class);
    verify(mail).send(message.capture());
    assertThat(message.getValue().getFrom()).isEqualTo("no-reply@tutor.local");
    assertThat(message.getValue().getTo()).containsExactly("student@tutor.local");
    assertThat(message.getValue().getSubject()).isEqualTo("Practice assigned");
    assertThat(message.getValue().getText())
        .isEqualTo("You have a new practice session.\n\nhttp://localhost:4310/practice/" + id);
    verify(notification).markEmailed(Instant.EPOCH);
  }

  @Test
  void leavesAnSmtpFailurePending() {
    doThrow(new MailSendException("SMTP unavailable"))
        .when(mail)
        .send(any(SimpleMailMessage.class));

    email.send(id);

    verify(notification, never()).markEmailed(any());
  }

  @Test
  void skipsOptOutAndMutedTypesBeforeLookingUpTheAddress() {
    when(preferences.get(user))
        .thenReturn(
            new PreferenceService.Preferences(false, List.of()),
            new PreferenceService.Preferences(true, List.of(PRACTICE_ASSIGNED)));

    email.send(id);
    email.send(id);

    verifyNoInteractions(users, mail);
  }

  @Test
  void skipsAnAlreadySentOrLockedNotification() {
    when(notifications.lockPendingEmail(id)).thenReturn(Optional.empty());

    email.send(id);

    verifyNoInteractions(preferences, users, mail);
  }

  @Test
  void leavesMissingAddressesPending() {
    when(users.findEmail(user)).thenReturn(Optional.empty());

    email.send(id);

    verifyNoInteractions(mail);
    verify(notification, never()).markEmailed(any());
  }
}
