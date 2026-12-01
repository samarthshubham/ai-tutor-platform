package io.github.samarthshubham.tutor.practice.service;

import io.github.samarthshubham.tutor.cms.api.LessonQuery;
import io.github.samarthshubham.tutor.practice.api.AdaptiveAvailability;
import io.github.samarthshubham.tutor.practice.domain.QuestionRepository;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
class AdaptiveBank implements AdaptiveAvailability {
  private final LessonQuery lessons;
  private final QuestionRepository questions;

  AdaptiveBank(LessonQuery lessons, QuestionRepository questions) {
    this.lessons = lessons;
    this.questions = questions;
  }

  @Override
  public Map<UUID, Long> unattemptedByPublishedTopic(UUID studentId, UUID courseId) {
    Map<UUID, Long> counts = new HashMap<>();
    for (var lesson : lessons.publishedSources(courseId)) counts.put(lesson.topicId(), 0L);
    for (var row : questions.unattemptedCounts(courseId, studentId)) {
      counts.computeIfPresent(row.topicId(), (id, previous) -> row.count());
    }
    return counts;
  }
}
