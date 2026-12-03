package io.github.samarthshubham.tutor.notify.service;

import static io.github.samarthshubham.tutor.notify.domain.NotificationType.ATTEMPT_GRADED;
import static io.github.samarthshubham.tutor.notify.domain.NotificationType.PRACTICE_ASSIGNED;
import static io.github.samarthshubham.tutor.notify.domain.NotificationType.SESSION_GRADED;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import io.github.samarthshubham.tutor.practice.api.AttemptGraded;
import io.github.samarthshubham.tutor.practice.api.PracticeAssigned;
import io.github.samarthshubham.tutor.practice.api.SessionGraded;
import java.math.BigDecimal;
import java.util.ArrayDeque;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.core.task.TaskRejectedException;

class NotificationListenerTest {
  private final RecipientResolver recipients = mock(RecipientResolver.class);
  private final NotificationTemplates templates = mock(NotificationTemplates.class);
  private final NotificationDelivery delivery = mock(NotificationDelivery.class);
  private final EmailNotifier email = mock(EmailNotifier.class);
  private final UUID session = UUID.randomUUID();
  private final UUID student = UUID.randomUUID();
  private final UUID course = UUID.randomUUID();

  @Test
  void defersResolutionAndIgnoresAutomaticAndModelAttemptGrades() {
    var pending = new ArrayDeque<Runnable>();
    var listener = new NotificationListener(pending::add, recipients, templates, delivery, email);
    UUID attempt = UUID.randomUUID();
    UUID topic = UUID.randomUUID();
    var rated = new AttemptGraded(attempt, session, student, topic, BigDecimal.TEN, "HUMAN");
    var text = new NotificationTemplates.Text("Result", "Practice answer", "/practice/" + session);
    when(templates.attemptGraded(rated)).thenReturn(text);

    listener.attemptGraded(
        new AttemptGraded(attempt, session, student, topic, BigDecimal.TEN, "AI"));
    listener.attemptGraded(
        new AttemptGraded(attempt, session, student, topic, BigDecimal.TEN, "AUTO"));
    listener.attemptGraded(rated);

    verifyNoInteractions(delivery);
    pending.remove().run();
    verify(delivery).send(ATTEMPT_GRADED, attempt, Map.of(student, text));
    assertThat(pending).isEmpty();
  }

  @Test
  void continuesAfterDeliveryAndQueueFailures() {
    var input = new PracticeAssigned(session, student, UUID.randomUUID(), course);
    var text = new NotificationTemplates.Text("Assigned", "New practice", "/practice/" + session);
    when(templates.practiceAssigned(session, course)).thenReturn(text);
    doThrow(IllegalStateException.class)
        .when(delivery)
        .send(PRACTICE_ASSIGNED, session, Map.of(student, text));
    var worker = new NotificationListener(Runnable::run, recipients, templates, delivery, email);
    var rejected =
        new NotificationListener(
            task -> {
              throw new TaskRejectedException("Queue full");
            },
            recipients,
            templates,
            delivery,
            email);

    assertThatCode(() -> worker.practiceAssigned(input)).doesNotThrowAnyException();
    assertThatCode(() -> rejected.practiceAssigned(input)).doesNotThrowAnyException();
    verify(delivery).send(PRACTICE_ASSIGNED, session, Map.of(student, text));
  }

  @Test
  void deliversStudentCopyWhenThereAreNoLinkedAdults() {
    var event = new SessionGraded(session, student, course, BigDecimal.TEN);
    var text = new NotificationTemplates.Text("Result", "Your grade", "/practice/" + session);
    when(templates.sessionGraded(event, "You")).thenReturn(text);

    new NotificationListener(Runnable::run, recipients, templates, delivery, email)
        .sessionGraded(event);

    verify(delivery).send(SESSION_GRADED, session, Map.of(student, text));
    verify(templates, never()).studentName(student);
  }
}
