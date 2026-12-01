package io.github.samarthshubham.tutor.practice.service;

import io.github.samarthshubham.tutor.ai.api.GenerationRequest;
import io.github.samarthshubham.tutor.ai.api.GenerationResult;
import io.github.samarthshubham.tutor.ai.api.QuestionGenerator;
import io.github.samarthshubham.tutor.ai.api.QuestionType;
import io.github.samarthshubham.tutor.cms.api.LessonIndexQuery;
import io.github.samarthshubham.tutor.cms.api.LessonQuery;
import io.github.samarthshubham.tutor.common.api.ConflictException;
import io.github.samarthshubham.tutor.common.api.ValidationException;
import io.github.samarthshubham.tutor.course.api.CourseAccess;
import io.github.samarthshubham.tutor.course.api.CourseQuery;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.practice.api.AdaptivePlanner;
import io.github.samarthshubham.tutor.practice.api.AdaptivePlanner.PlannedSlot;
import io.github.samarthshubham.tutor.practice.domain.PracticeSessionRepository;
import io.github.samarthshubham.tutor.practice.domain.Question;
import io.github.samarthshubham.tutor.practice.domain.QuestionRepository;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.task.AsyncTaskExecutor;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class AdaptiveSessionService {
  private static final Logger LOG = LoggerFactory.getLogger(AdaptiveSessionService.class);
  private static final Duration GENERATION_BUDGET = Duration.ofSeconds(30);
  private static final int MAX_GENERATED_TOPICS = 2;

  private record Batch(
      UUID topicId,
      int lessonVersion,
      GenerationRequest request,
      List<Integer> positions,
      GenerationResult result) {}

  private final AdaptivePlanner planner;
  private final CourseAccess access;
  private final CourseQuery courses;
  private final LessonQuery lessons;
  private final LessonIndexQuery indexes;
  private final QuestionRepository questions;
  private final PracticeSessionRepository sessions;
  private final SessionService sessionService;
  private final QuestionGenerator generator;
  private final AsyncTaskExecutor executor;
  private final TransactionTemplate transactions;
  private final Clock clock;

  AdaptiveSessionService(
      AdaptivePlanner planner,
      CourseAccess access,
      CourseQuery courses,
      LessonQuery lessons,
      LessonIndexQuery indexes,
      QuestionRepository questions,
      PracticeSessionRepository sessions,
      SessionService sessionService,
      QuestionGenerator generator,
      @Qualifier("adaptiveGenerationExecutor") AsyncTaskExecutor executor,
      PlatformTransactionManager transactionManager,
      Clock clock) {
    this.planner = planner;
    this.access = access;
    this.courses = courses;
    this.lessons = lessons;
    this.indexes = indexes;
    this.questions = questions;
    this.sessions = sessions;
    this.sessionService = sessionService;
    this.generator = generator;
    this.executor = executor;
    this.transactions = new TransactionTemplate(transactionManager);
    this.clock = clock;
  }

  @Transactional(propagation = Propagation.NEVER)
  public SessionView start(CurrentUser student, UUID courseId, UUID topicId, int count) {
    if (topicId != null) {
      throw new ValidationException(
          "Request is not valid", Map.of("topicId", "must be omitted for ADAPTIVE"));
    }
    access.requireCourseAccess(student, courseId);
    var plan = planner.plan(student.id(), courseId, count);
    Map<Integer, UUID> selected = new TreeMap<>();
    Map<UUID, List<Integer>> shortages = new LinkedHashMap<>();
    selectFromBank(student.id(), plan, selected, shortages);
    var generated = generate(student.id(), courseId, plan, shortages);
    return transactions.execute(status -> persist(student, courseId, selected, generated));
  }

  private void selectFromBank(
      UUID studentId,
      List<PlannedSlot> plan,
      Map<Integer, UUID> selected,
      Map<UUID, List<Integer>> shortages) {
    var used = new HashSet<UUID>();
    for (int position = 0; position < plan.size(); position++) {
      var slot = plan.get(position);
      var available =
          questions.nearestUnattempted(
              slot.topicId(), studentId, slot.difficulty(), PageRequest.ofSize(plan.size()));
      var chosen = available.stream().filter(used::add).findFirst();
      if (chosen.isPresent()) {
        selected.put(position, chosen.get());
      } else {
        shortages.computeIfAbsent(slot.topicId(), id -> new ArrayList<>()).add(position);
      }
    }
  }

  private List<Batch> generate(
      UUID studentId, UUID courseId, List<PlannedSlot> plan, Map<UUID, List<Integer>> shortages) {
    if (shortages.isEmpty()) return List.of();
    long deadline = System.nanoTime() + GENERATION_BUDGET.toNanos();
    var sources = lessons.publishedSources(courseId);
    List<Batch> generated = new ArrayList<>();
    int calls = 0;
    for (var entry : shortages.entrySet()) {
      if (calls == MAX_GENERATED_TOPICS || deadline - System.nanoTime() <= 0) break;
      UUID topicId = entry.getKey();
      var positions = entry.getValue();
      var source =
          sources.stream()
              .filter(lesson -> lesson.topicId().equals(topicId))
              .filter(lesson -> indexes.isIndexed(lesson.id(), lesson.publishedVersion()))
              .findFirst();
      var topic = courses.findTopic(topicId);
      if (source.isEmpty() || topic.isEmpty()) continue;
      var lesson = source.get();
      var request =
          new GenerationRequest(
              studentId,
              courseId,
              lesson.id(),
              topic.get().name(),
              QuestionType.SHORT,
              plan.get(positions.getFirst()).difficulty(),
              positions.size());
      long remaining = deadline - System.nanoTime();
      if (remaining <= 0) break;
      calls++;
      try {
        var task = executor.submit(() -> generator.generate(request));
        try {
          var result = task.get(Math.max(0, deadline - System.nanoTime()), TimeUnit.NANOSECONDS);
          if (deadline - System.nanoTime() > 0) {
            generated.add(
                new Batch(topicId, lesson.publishedVersion(), request, positions, result));
          }
        } catch (TimeoutException e) {
          task.cancel(true);
          break;
        } catch (InterruptedException e) {
          task.cancel(true);
          Thread.currentThread().interrupt();
          break;
        }
      } catch (ExecutionException | TaskRejectedException e) {
        var failure = e.getCause() == null ? e : e.getCause();
        LOG.warn(
            "Adaptive question generation failed for topic {} with {}",
            topicId,
            failure.getClass().getSimpleName());
      }
    }
    return generated;
  }

  private SessionView persist(
      CurrentUser student, UUID courseId, Map<Integer, UUID> selected, List<Batch> generated) {
    access.requireCourseAccess(student, courseId);
    sessions.lockStudentCreation(student.id());
    if (!selected.isEmpty()) {
      var valid =
          new HashSet<>(questions.stillUnattempted(List.copyOf(selected.values()), student.id()));
      selected.values().removeIf(id -> !valid.contains(id));
    }
    for (var batch : generated) {
      var current = lessons.findPublished(batch.request().lessonId());
      if (current.isEmpty() || current.get().version() != batch.lessonVersion()) continue;
      var now = clock.instant();
      var drafts = batch.result().questions();
      for (int index = 0; index < Math.min(drafts.size(), batch.positions().size()); index++) {
        var question =
            Question.adaptiveDraft(
                batch.request(), batch.topicId(), drafts.get(index), batch.result(), now);
        questions.save(question);
        selected.put(batch.positions().get(index), question.getId());
      }
    }
    if (selected.isEmpty())
      throw new ConflictException("No questions are available for adaptive practice");
    return sessionService.createAdaptive(student.id(), courseId, List.copyOf(selected.values()));
  }
}
