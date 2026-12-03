package io.github.samarthshubham.tutor.notify.service;

import static io.github.samarthshubham.tutor.notify.domain.NotificationType.ATTEMPT_GRADED;
import static io.github.samarthshubham.tutor.notify.domain.NotificationType.LESSON_PUBLISHED;
import static io.github.samarthshubham.tutor.notify.domain.NotificationType.PRACTICE_ASSIGNED;
import static io.github.samarthshubham.tutor.notify.domain.NotificationType.QUESTIONS_GENERATED;
import static io.github.samarthshubham.tutor.notify.domain.NotificationType.SESSION_GRADED;

import io.github.samarthshubham.tutor.cms.api.LessonPublished;
import io.github.samarthshubham.tutor.notify.domain.NotificationType;
import io.github.samarthshubham.tutor.practice.api.AttemptGraded;
import io.github.samarthshubham.tutor.practice.api.PracticeAssigned;
import io.github.samarthshubham.tutor.practice.api.QuestionsGenerated;
import io.github.samarthshubham.tutor.practice.api.SessionGraded;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.task.TaskExecutor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
class NotificationListener {
  private static final Logger LOG = LoggerFactory.getLogger(NotificationListener.class);

  private final TaskExecutor executor;
  private final RecipientResolver recipients;
  private final NotificationTemplates templates;
  private final NotificationDelivery delivery;
  private final EmailNotifier email;

  NotificationListener(
      @Qualifier("notificationExecutor") TaskExecutor executor,
      RecipientResolver recipients,
      NotificationTemplates templates,
      NotificationDelivery delivery,
      EmailNotifier email) {
    this.executor = executor;
    this.recipients = recipients;
    this.templates = templates;
    this.delivery = delivery;
    this.email = email;
  }

  @TransactionalEventListener
  public void lessonPublished(LessonPublished event) {
    enqueue(
        LESSON_PUBLISHED,
        event.lessonId(),
        () -> {
          var text = templates.lessonPublished(event.lessonId(), event.topicId());
          return recipients.enrolledStudents(event.courseId()).stream()
              .collect(Collectors.toMap(Function.identity(), ignored -> text));
        });
  }

  @TransactionalEventListener
  public void practiceAssigned(PracticeAssigned event) {
    enqueue(
        PRACTICE_ASSIGNED,
        event.sessionId(),
        () ->
            Map.of(
                event.studentId(),
                templates.practiceAssigned(event.sessionId(), event.courseId())));
  }

  @TransactionalEventListener
  public void attemptGraded(AttemptGraded event) {
    if ("HUMAN".equals(event.source())) {
      enqueue(
          ATTEMPT_GRADED,
          event.attemptId(),
          () -> Map.of(event.studentId(), templates.attemptGraded(event)));
    }
  }

  @TransactionalEventListener
  public void sessionGraded(SessionGraded event) {
    enqueue(
        SESSION_GRADED,
        event.sessionId(),
        () -> {
          var recipientsById = new HashMap<UUID, NotificationTemplates.Text>();
          recipientsById.put(event.studentId(), templates.sessionGraded(event, "You"));
          var adults = recipients.linkedAdults(event.studentId());
          if (!adults.isEmpty()) {
            var text = templates.sessionGraded(event, templates.studentName(event.studentId()));
            adults.forEach(adult -> recipientsById.put(adult, text));
          }
          return recipientsById;
        });
  }

  @TransactionalEventListener
  public void questionsGenerated(QuestionsGenerated event) {
    enqueue(
        QUESTIONS_GENERATED,
        event.jobId(),
        () -> Map.of(event.requestedBy(), templates.questionsGenerated(event)));
  }

  private void enqueue(
      NotificationType type,
      UUID subjectId,
      Supplier<Map<UUID, NotificationTemplates.Text>> content) {
    try {
      executor.execute(() -> {
        try {
          delivery.send(type, subjectId, content.get()).forEach(email::send);
        } catch (RuntimeException ex) {
          logFailure(type, subjectId, ex);
        }
      });
    } catch (RuntimeException ex) {
      logFailure(type, subjectId, ex);
    }
  }

  private static void logFailure(NotificationType type, UUID subjectId, RuntimeException ex) {
    LOG.warn(
        "Notification {} for {} failed with {}", type, subjectId, ex.getClass().getSimpleName());
  }
}
