package io.github.samarthshubham.tutor.practice.service;

import static io.github.samarthshubham.tutor.practice.domain.GenerationStatus.PENDING;
import static io.github.samarthshubham.tutor.practice.domain.GenerationStatus.RUNNING;

import io.github.samarthshubham.tutor.ai.api.GenerationRequest;
import io.github.samarthshubham.tutor.ai.api.GenerationResult;
import io.github.samarthshubham.tutor.cms.api.LessonIndexQuery;
import io.github.samarthshubham.tutor.cms.api.LessonQuery;
import io.github.samarthshubham.tutor.common.api.ConflictException;
import io.github.samarthshubham.tutor.course.api.CourseQuery;
import io.github.samarthshubham.tutor.course.api.CourseStatus;
import io.github.samarthshubham.tutor.practice.api.QuestionsGenerated;
import io.github.samarthshubham.tutor.practice.domain.GenerationJob;
import io.github.samarthshubham.tutor.practice.domain.GenerationJobRepository;
import io.github.samarthshubham.tutor.practice.domain.Question;
import io.github.samarthshubham.tutor.practice.domain.QuestionRepository;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(propagation = Propagation.REQUIRES_NEW)
class GenerationJobStore {

  record Claimed(GenerationRequest request, int lessonVersion) {}

  private static final String LESSON_CHANGED = "The source lesson changed. Start another job.";

  private final GenerationJobRepository jobs;
  private final QuestionRepository questions;
  private final LessonIndexQuery indexes;
  private final LessonQuery lessons;
  private final CourseQuery courses;
  private final ApplicationEventPublisher events;
  private final Clock clock;

  GenerationJobStore(
      GenerationJobRepository jobs,
      QuestionRepository questions,
      LessonIndexQuery indexes,
      LessonQuery lessons,
      CourseQuery courses,
      ApplicationEventPublisher events,
      Clock clock) {
    this.jobs = jobs;
    this.questions = questions;
    this.indexes = indexes;
    this.lessons = lessons;
    this.courses = courses;
    this.events = events;
    this.clock = clock;
  }

  public Optional<Claimed> claim(UUID id) {
    return jobs.lockById(id)
        .filter(job -> job.getStatus() == PENDING)
        .flatMap(job -> {
          var lesson = lessons.findPublished(job.getLessonId());
          if (lesson.isEmpty()
              || !indexes.isIndexed(job.getLessonId(), lesson.get().version())
              || !courseStillWritable(job)) {
            fail(job, LESSON_CHANGED);
            return Optional.empty();
          }
          String topic = courses.findTopic(job.getTopicId()).orElseThrow().name();
          job.start(clock.instant());
          return Optional.of(
              new Claimed(
                  new GenerationRequest(
                      job.getRequestedBy(),
                      job.getCourseId(),
                      job.getLessonId(),
                      topic,
                      job.getType(),
                      job.getDifficulty(),
                      job.getCount()),
                  lesson.get().version()));
        });
  }

  public void complete(UUID id, int lessonVersion, GenerationResult result) {
    jobs.lockById(id)
        .filter(job -> job.getStatus() == RUNNING)
        .ifPresent(job -> {
          boolean current =
              lessons
                  .findPublished(job.getLessonId())
                  .filter(lesson -> lesson.version() == lessonVersion)
                  .isPresent();
          if (!current || !courseStillWritable(job)) {
            throw new ConflictException(LESSON_CHANGED);
          }
          var now = clock.instant();
          var drafts =
              result.questions().stream()
                  .map(question -> Question.generated(job, question, result, now))
                  .toList();
          questions.saveAllAndFlush(drafts);
          job.complete(drafts.size(), result.skippedDuplicates(), now);
          events.publishEvent(
              new QuestionsGenerated(
                  job.getId(), job.getRequestedBy(), drafts.size(), false, job.getTopicId()));
        });
  }

  public void fail(UUID id, String message) {
    jobs.lockById(id)
        .filter(job -> job.getStatus() == PENDING || job.getStatus() == RUNNING)
        .ifPresent(job -> fail(job, message));
  }

  public List<UUID> recover() {
    var cutoff = clock.instant().minus(Duration.ofMinutes(10));
    for (var job : jobs.findByStatusAndStartedAtBefore(RUNNING, cutoff)) {
      fail(job, "Question generation was interrupted. Start another job.");
    }
    return jobs.findByStatus(PENDING).stream().map(GenerationJob::getId).toList();
  }

  private boolean courseStillWritable(GenerationJob job) {
    return courses
        .findCourse(job.getCourseId())
        .filter(course ->
            course.status() == CourseStatus.ACTIVE
                && course.teacherId().equals(job.getRequestedBy()))
        .isPresent();
  }

  private void fail(GenerationJob job, String message) {
    job.fail(message, clock.instant());
    events.publishEvent(
        new QuestionsGenerated(job.getId(), job.getRequestedBy(), 0, true, job.getTopicId()));
  }
}
