package io.github.samarthshubham.tutor.practice.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.identity.api.Role;
import io.github.samarthshubham.tutor.practice.api.AttemptGraded;
import java.io.IOException;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.core.task.SyncTaskExecutor;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

class SessionEventPublisherTest {
  private final SessionEventSnapshot snapshots = mock(SessionEventSnapshot.class);
  private final SessionEventPublisher publisher =
      new SessionEventPublisher(snapshots, new SyncTaskExecutor());
  private final UUID id = UUID.randomUUID();
  private final CurrentUser student =
      new CurrentUser(UUID.randomUUID(), "student", Role.STUDENT, UUID.randomUUID());

  @Test
  void removesCompletedAndDeadConnectionsAndKeepsOthersAlive() throws IOException {
    when(snapshots.forStudent(student, id))
        .thenReturn(new SessionEventSnapshot.Snapshot(List.of(), null));
    var closed = mock(SseEmitter.class);
    var dead = mock(SseEmitter.class);
    var live = mock(SseEmitter.class);
    publisher.subscribe(student, id, closed);
    publisher.subscribe(student, id, dead);
    publisher.subscribe(student, id, live);
    var completion = ArgumentCaptor.forClass(Runnable.class);
    verify(closed).onCompletion(completion.capture());
    completion.getValue().run();
    doThrow(new IOException("Closed connection"))
        .when(dead)
        .send(any(SseEmitter.SseEventBuilder.class));

    publisher.keepAlive();
    publisher.keepAlive();

    verify(closed, never()).send(any(SseEmitter.SseEventBuilder.class));
    verify(dead).send(any(SseEmitter.SseEventBuilder.class));
    var sent = ArgumentCaptor.forClass(SseEmitter.SseEventBuilder.class);
    verify(live, times(2)).send(sent.capture());
    assertThat(sent.getValue().build())
        .singleElement()
        .satisfies(data -> assertThat(data.getData()).isEqualTo(": keep-alive\n\n"));
  }

  @Test
  void avoidsReplayingTheSameGradeOnTheCommitCallback() throws IOException {
    var attempt = UUID.randomUUID();
    var initial = new SessionEventSnapshot.AttemptGrade(UUID.randomUUID(), attempt, BigDecimal.TEN);
    var snapshot = new SessionEventSnapshot.Snapshot(List.of(initial), null);
    when(snapshots.forStudent(student, id)).thenReturn(snapshot);
    when(snapshots.afterCommit(id)).thenReturn(snapshot);
    var emitter = mock(SseEmitter.class);
    publisher.subscribe(student, id, emitter);
    publisher.graded(
        new AttemptGraded(attempt, id, student.id(), UUID.randomUUID(), BigDecimal.TEN, "AI"));
    verify(emitter).send(any(SseEmitter.SseEventBuilder.class));
    verify(emitter, never()).complete();
  }
}
