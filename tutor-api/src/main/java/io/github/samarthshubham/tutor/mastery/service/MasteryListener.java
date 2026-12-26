package io.github.samarthshubham.tutor.mastery.service;

import io.github.samarthshubham.tutor.mastery.domain.TopicMastery;
import io.github.samarthshubham.tutor.mastery.domain.TopicMasteryId;
import io.github.samarthshubham.tutor.mastery.domain.TopicMasteryRepository;
import io.github.samarthshubham.tutor.practice.api.AttemptGraded;
import io.github.samarthshubham.tutor.practice.api.PracticeQuery;
import io.github.samarthshubham.tutor.practice.api.SessionDeleted;
import io.github.samarthshubham.tutor.practice.api.TopicGrade;
import java.util.Comparator;
import java.util.UUID;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class MasteryListener {
  private final TopicMasteryRepository mastery;
  private final PracticeQuery practice;

  MasteryListener(TopicMasteryRepository mastery, PracticeQuery practice) {
    this.mastery = mastery;
    this.practice = practice;
  }

  @EventListener
  @Transactional
  public void graded(AttemptGraded event) {
    mastery.lockStudent(event.studentId());
    recalculate(event.studentId(), event.topicId());
  }

  @EventListener
  public void sessionDeleted(SessionDeleted event) {
    mastery.lockStudent(event.studentId());
    event.topicIds().forEach(topicId -> recalculate(event.studentId(), topicId));
  }

  private void recalculate(UUID studentId, UUID topicId) {
    var grades = practice.effectiveTopicGrades(studentId, topicId);
    var id = new TopicMasteryId(studentId, topicId);
    if (grades.isEmpty()) {
      mastery.findById(id).ifPresent(mastery::delete);
      return;
    }
    var row =
        mastery
            .findById(id)
            .orElseGet(() -> new TopicMastery(id, grades.getFirst().firstGradedAt()));
    var score = MasteryCalculator.calculate(grades.stream().map(TopicGrade::score).toList());
    var updatedAt =
        grades.stream()
            .map(TopicGrade::effectiveGradedAt)
            .max(Comparator.naturalOrder())
            .orElseThrow();
    row.record(score, grades.size(), grades.getLast().attemptId(), updatedAt);
    mastery.save(row);
  }
}
