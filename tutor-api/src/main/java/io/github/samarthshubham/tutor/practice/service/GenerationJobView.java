package io.github.samarthshubham.tutor.practice.service;

import io.github.samarthshubham.tutor.ai.api.QuestionType;
import io.github.samarthshubham.tutor.practice.domain.GenerationJob;
import io.github.samarthshubham.tutor.practice.domain.GenerationStatus;
import java.time.Instant;
import java.util.UUID;

public record GenerationJobView(
    UUID id,
    UUID lessonId,
    UUID topicId,
    QuestionType type,
    int difficulty,
    int count,
    GenerationStatus status,
    int createdCount,
    int skippedDuplicates,
    String error,
    Instant createdAt,
    Instant finishedAt) {
  static GenerationJobView from(GenerationJob job) {
    return new GenerationJobView(
        job.getId(),
        job.getLessonId(),
        job.getTopicId(),
        job.getType(),
        job.getDifficulty(),
        job.getCount(),
        job.getStatus(),
        job.getCreatedCount(),
        job.getSkippedDuplicates(),
        job.getError(),
        job.getCreatedAt(),
        job.getFinishedAt());
  }
}
