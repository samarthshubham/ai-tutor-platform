package io.github.samarthshubham.tutor.mastery.service;

import io.github.samarthshubham.tutor.mastery.domain.TopicMastery;
import io.github.samarthshubham.tutor.mastery.domain.TopicMasteryId;
import io.github.samarthshubham.tutor.mastery.domain.TopicMasteryRepository;
import io.github.samarthshubham.tutor.practice.api.AttemptGraded;
import io.github.samarthshubham.tutor.practice.api.PracticeQuery;
import io.github.samarthshubham.tutor.practice.api.TopicGrade;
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
    var grades = practice.effectiveTopicGrades(event.studentId(), event.topicId());
    if (grades.isEmpty()) return;

    var id = new TopicMasteryId(event.studentId(), event.topicId());
    var row =
        mastery.findById(id).orElseGet(() -> new TopicMastery(id, grades.getFirst().gradedAt()));
    var score = MasteryCalculator.calculate(grades.stream().map(TopicGrade::score).toList());
    var latest = grades.getLast();
    row.record(score, grades.size(), latest.attemptId(), latest.gradedAt());
    mastery.save(row);
  }
}
