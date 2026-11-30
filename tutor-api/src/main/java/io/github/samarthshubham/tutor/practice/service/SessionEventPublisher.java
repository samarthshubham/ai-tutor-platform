package io.github.samarthshubham.tutor.practice.service;

import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.practice.api.AttemptGraded;
import io.github.samarthshubham.tutor.practice.domain.AttemptStatus;
import java.io.IOException;
import java.math.BigDecimal;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.task.TaskExecutor;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@Component
public class SessionEventPublisher {
  private record AttemptEvent(UUID attemptId, AttemptStatus status, BigDecimal score) {}

  private record SessionEvent(UUID sessionId, BigDecimal averageScore) {}

  private static final class Subscription {
    private final SseEmitter emitter;
    private final Map<UUID, UUID> sentGrades = new HashMap<>();

    Subscription(SseEmitter emitter) {
      this.emitter = emitter;
    }
  }

  private final List<Map<UUID, List<Subscription>>> groups =
      IntStream.range(0, 64).<Map<UUID, List<Subscription>>>mapToObj(i -> new HashMap<>()).toList();
  private final SessionEventSnapshot snapshots;

  private final TaskExecutor delivery;

  SessionEventPublisher(
      SessionEventSnapshot snapshots, @Qualifier("sessionEventScheduler") TaskExecutor delivery) {
    this.delivery = delivery;
    this.snapshots = snapshots;
  }

  public SseEmitter open(CurrentUser user, UUID sessionId) {
    var emitter = new SseEmitter(Duration.ofMinutes(10).toMillis());
    subscribe(user, sessionId, emitter);
    return emitter;
  }

  void subscribe(CurrentUser user, UUID sessionId, SseEmitter emitter) {
    var group = group(sessionId);
    synchronized (group) {
      var snapshot = snapshots.forStudent(user, sessionId);
      var subscriber = new Subscription(emitter);
      group.computeIfAbsent(sessionId, id -> new ArrayList<>()).add(subscriber);
      emitter.onCompletion(() -> remove(sessionId, subscriber));
      emitter.onTimeout(() -> remove(sessionId, subscriber));
      emitter.onError(error -> remove(sessionId, subscriber));
      publish(sessionId, subscriber, snapshot);
    }
  }

  @TransactionalEventListener
  public void graded(AttemptGraded grade) {
    delivery.execute(() -> publishCommitted(grade.sessionId()));
  }

  private void publishCommitted(UUID id) {
    var group = group(id);
    synchronized (group) {
      var subscribers = group.get(id);
      if (subscribers == null) return;
      // A later commit can be observed before its callback. Reconcile every current grade
      // before closing the stream so that neither replay nor concurrent commits lose results.
      var snapshot = snapshots.afterCommit(id);
      for (var subscriber : List.copyOf(subscribers)) publish(id, subscriber, snapshot);
    }
  }

  @Scheduled(fixedRate = 20_000, scheduler = "sessionEventScheduler")
  void keepAlive() {
    for (var group : groups) {
      synchronized (group) {
        for (var session : Map.copyOf(group).entrySet()) {
          for (var subscriber : List.copyOf(session.getValue())) {
            try {
              subscriber.emitter.send(SseEmitter.event().comment(" keep-alive"));
            } catch (IOException | IllegalStateException ex) {
              remove(session.getKey(), subscriber);
            }
          }
        }
      }
    }
  }

  private void publish(UUID id, Subscription subscriber, SessionEventSnapshot.Snapshot snapshot) {
    try {
      for (var grade : snapshot.attempts()) {
        if (grade.gradeId().equals(subscriber.sentGrades.get(grade.attemptId()))) continue;
        subscriber.emitter.send(
            SseEmitter.event()
                .name("attempt-graded")
                .data(
                    new AttemptEvent(grade.attemptId(), AttemptStatus.GRADED, grade.score()),
                    MediaType.APPLICATION_JSON));
        subscriber.sentGrades.put(grade.attemptId(), grade.gradeId());
      }
      if (snapshot.averageScore() != null) {
        subscriber.emitter.send(
            SseEmitter.event()
                .name("session-graded")
                .data(new SessionEvent(id, snapshot.averageScore()), MediaType.APPLICATION_JSON));
        remove(id, subscriber);
        subscriber.emitter.complete();
      }
    } catch (IOException | IllegalStateException ex) {
      remove(id, subscriber);
    }
  }

  private Map<UUID, List<Subscription>> group(UUID id) {
    return groups.get(Math.floorMod(id.hashCode(), groups.size()));
  }

  private void remove(UUID id, Subscription subscriber) {
    var group = group(id);
    synchronized (group) {
      var subscribers = group.get(id);
      if (subscribers != null) {
        subscribers.remove(subscriber);
        if (subscribers.isEmpty()) group.remove(id);
      }
    }
  }
}
