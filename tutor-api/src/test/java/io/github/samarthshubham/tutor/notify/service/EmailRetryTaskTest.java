package io.github.samarthshubham.tutor.notify.service;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import io.github.samarthshubham.tutor.notify.domain.NotificationRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class EmailRetryTaskTest {
  private final NotificationRepository notifications = mock(NotificationRepository.class);
  private final EmailNotifier email = mock(EmailNotifier.class);
  private final Clock clock = Clock.fixed(Instant.EPOCH.plus(Duration.ofHours(1)), ZoneOffset.UTC);
  private final EmailRetryTask task = new EmailRetryTask(notifications, email, clock);

  @Test
  void retriesOnlyCandidatesReturnedForTheLastHour() {
    UUID candidate = UUID.randomUUID();
    when(email.configured()).thenReturn(true);
    when(notifications.pendingEmailIds(Instant.EPOCH)).thenReturn(List.of(candidate));

    task.retry();

    verify(email).send(candidate);
  }

  @Test
  void doesNotPollIfMailIsUnconfigured() {
    task.retry();

    verifyNoInteractions(notifications);
  }
}
