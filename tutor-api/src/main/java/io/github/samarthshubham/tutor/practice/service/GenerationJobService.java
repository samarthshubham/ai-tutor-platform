package io.github.samarthshubham.tutor.practice.service;

import io.github.samarthshubham.tutor.ai.api.QuestionType;
import io.github.samarthshubham.tutor.cms.api.LessonIndexQuery;
import io.github.samarthshubham.tutor.cms.api.LessonStatus;
import io.github.samarthshubham.tutor.common.api.ConflictException;
import io.github.samarthshubham.tutor.common.api.NotFoundException;
import io.github.samarthshubham.tutor.course.api.CourseAccess;
import io.github.samarthshubham.tutor.course.api.CourseQuery;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.practice.domain.GenerationJob;
import io.github.samarthshubham.tutor.practice.domain.GenerationJobRepository;
import java.time.Clock;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class GenerationJobService {

  private final GenerationJobRepository jobs;
  private final QuestionBankScope scope;
  private final CourseAccess access;
  private final CourseQuery courses;
  private final LessonIndexQuery indexes;
  private final ApplicationEventPublisher events;
  private final Clock clock;

  GenerationJobService(
      GenerationJobRepository jobs,
      QuestionBankScope scope,
      CourseAccess access,
      CourseQuery courses,
      LessonIndexQuery indexes,
      ApplicationEventPublisher events,
      Clock clock) {
    this.jobs = jobs;
    this.scope = scope;
    this.access = access;
    this.courses = courses;
    this.indexes = indexes;
    this.events = events;
    this.clock = clock;
  }

  @Transactional
  public GenerationJobView start(
      CurrentUser user, UUID lessonId, UUID topicId, QuestionType type, int difficulty, int count) {
    var lesson = scope.requireLesson(lessonId);
    UUID courseId = lesson.courseId();
    scope.requireWritable(user, courseId);
    scope.requireTopic(courseId, topicId);
    if (lesson.status() == LessonStatus.ARCHIVED
        || lesson.publishedVersion() == null
        || !indexes.isIndexed(lessonId, lesson.publishedVersion())) {
      throw new ConflictException("The lesson must be indexed before generating questions");
    }
    var job =
        jobs.save(
            new GenerationJob(
                user.id(), courseId, lessonId, topicId, type, difficulty, count, clock.instant()));
    events.publishEvent(new GenerationJobRequested(job.getId()));
    return GenerationJobView.from(job);
  }

  public GenerationJobView get(CurrentUser user, UUID id) {
    var job =
        jobs.findById(id).orElseThrow(() -> new NotFoundException("Generation job not found"));
    if (!access.canSeeCourse(user, job.getCourseId())) {
      throw new NotFoundException("Generation job not found");
    }
    return GenerationJobView.from(job);
  }

  public List<GenerationJobView> recent(CurrentUser user, UUID courseId) {
    Set<UUID> courseIds;
    if (courseId == null) {
      courseIds = courses.visibleCourseIds(user);
    } else {
      access.requireCourseAccess(user, courseId);
      courseIds = Set.of(courseId);
    }
    return courseIds.isEmpty()
        ? List.of()
        : jobs
            .findByCourseIdIn(
                courseIds,
                PageRequest.of(
                    0, 100, Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"))))
            .stream()
            .map(GenerationJobView::from)
            .toList();
  }
}
