package io.github.samarthshubham.tutor.mastery.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import io.github.samarthshubham.tutor.mastery.domain.TopicMastery;
import io.github.samarthshubham.tutor.mastery.domain.TopicMasteryId;
import io.github.samarthshubham.tutor.mastery.domain.TopicMasteryRepository;
import io.github.samarthshubham.tutor.practice.api.AttemptGraded;
import io.github.samarthshubham.tutor.practice.api.PracticeQuery;
import io.github.samarthshubham.tutor.practice.api.TopicGrade;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class MasteryListenerTest {
  @Mock TopicMasteryRepository mastery;
  @Mock PracticeQuery practice;

  private static final Instant GRADED_AT = Instant.parse("2026-11-19T09:36:00Z");
  private final UUID student = UUID.randomUUID();
  private final UUID topic = UUID.randomUUID();
  private final UUID attempt = UUID.randomUUID();
  private final AttemptGraded event =
      new AttemptGraded(attempt, UUID.randomUUID(), student, topic, new BigDecimal("40"), "AUTO");

  @Test
  void projectsEffectiveGradesAfterAcquiringTheStudentLock() {
    var id = new TopicMasteryId(student, topic);
    when(practice.effectiveTopicGrades(student, topic))
        .thenReturn(
            List.of(
                new TopicGrade(
                    UUID.randomUUID(),
                    new BigDecimal("80"),
                    GRADED_AT.minusSeconds(1),
                    GRADED_AT.plusSeconds(1)),
                new TopicGrade(attempt, new BigDecimal("90"), GRADED_AT, GRADED_AT)));
    when(mastery.findById(id)).thenReturn(Optional.empty());

    new MasteryListener(mastery, practice).graded(event);

    var order = inOrder(mastery, practice);
    order.verify(mastery).lockStudent(student);
    order.verify(practice).effectiveTopicGrades(student, topic);
    var row = ArgumentCaptor.forClass(TopicMastery.class);
    order.verify(mastery).save(row.capture());
    assertThat(row.getValue().getMastery()).isEqualTo(0.83);
    assertThat(row.getValue().getAttempts()).isEqualTo(2);
    assertThat(row.getValue().getUpdatedAt()).isEqualTo(GRADED_AT.plusSeconds(1));
  }

  @Test
  void ignoresEventsWithoutAnEffectiveGrade() {
    when(practice.effectiveTopicGrades(student, topic)).thenReturn(List.of());
    new MasteryListener(mastery, practice).graded(event);
    verify(mastery, never()).save(any());
  }
}
