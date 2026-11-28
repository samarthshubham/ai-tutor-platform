package io.github.samarthshubham.tutor.practice.service;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import io.github.samarthshubham.tutor.common.api.NotFoundException;
import io.github.samarthshubham.tutor.identity.api.*;
import io.github.samarthshubham.tutor.practice.domain.*;
import jakarta.persistence.EntityManager;
import java.time.Clock;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;

class SubmitServiceTest {
  @Test
  void missingOwnershipHidesTheAttemptBeforeWritingOrPublishing() {
    var attempts = mock(AttemptRepository.class);
    var sessions = mock(PracticeSessionRepository.class);
    var events = mock(ApplicationEventPublisher.class);
    var service =
        new SubmitService(
            sessions,
            attempts,
            mock(SessionService.class),
            mock(EntityManager.class),
            events,
            Clock.systemUTC());
    var user = new CurrentUser(UUID.randomUUID(), "student", Role.STUDENT, UUID.randomUUID());
    assertThatThrownBy(() -> service.submit(user, UUID.randomUUID(), "an answer", null))
        .isInstanceOf(NotFoundException.class);
    verifyNoInteractions(sessions, events);
  }
}
