package io.github.samarthshubham.tutor.practice.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import io.github.samarthshubham.tutor.ai.api.GenerationResult;
import io.github.samarthshubham.tutor.ai.api.QuestionGenerator;
import io.github.samarthshubham.tutor.cms.api.LessonIndexQuery;
import io.github.samarthshubham.tutor.cms.api.LessonQuery;
import io.github.samarthshubham.tutor.cms.api.LessonRef;
import io.github.samarthshubham.tutor.cms.api.LessonStatus;
import io.github.samarthshubham.tutor.common.api.ConflictException;
import io.github.samarthshubham.tutor.common.api.ValidationException;
import io.github.samarthshubham.tutor.course.api.CourseAccess;
import io.github.samarthshubham.tutor.course.api.CourseQuery;
import io.github.samarthshubham.tutor.course.api.TopicRef;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.practice.api.AdaptivePlanner;
import io.github.samarthshubham.tutor.practice.api.AdaptivePlanner.PlannedSlot;
import io.github.samarthshubham.tutor.practice.domain.PracticeSessionRepository;
import io.github.samarthshubham.tutor.practice.domain.QuestionRepository;
import java.time.Clock;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentMatchers;
import org.springframework.core.task.AsyncTaskExecutor;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;

class AdaptiveSessionServiceTest {
  private final AdaptivePlanner planner = mock(AdaptivePlanner.class);
  private final CourseAccess access = mock(CourseAccess.class);
  private final CourseQuery courses = mock(CourseQuery.class);
  private final LessonQuery lessons = mock(LessonQuery.class);
  private final LessonIndexQuery indexes = mock(LessonIndexQuery.class);
  private final QuestionRepository questions = mock(QuestionRepository.class);
  private final PracticeSessionRepository sessions = mock(PracticeSessionRepository.class);
  private final SessionService writer = mock(SessionService.class);
  private final QuestionGenerator generator = mock(QuestionGenerator.class);
  private final AsyncTaskExecutor executor = mock(AsyncTaskExecutor.class);
  private final PlatformTransactionManager transactions = mock(PlatformTransactionManager.class);
  private final CurrentUser student = mock(CurrentUser.class);
  private final UUID course = UUID.randomUUID();
  private final UUID studentId = UUID.randomUUID();
  private final UUID first = UUID.randomUUID();
  private final UUID second = UUID.randomUUID();
  private final UUID third = UUID.randomUUID();
  private final AdaptiveSessionService service =
      new AdaptiveSessionService(
          planner,
          access,
          courses,
          lessons,
          indexes,
          questions,
          sessions,
          writer,
          generator,
          executor,
          transactions,
          Clock.systemUTC());

  @BeforeEach
  void transactionAndPublishedTopics() {
    when(student.id()).thenReturn(studentId);
    when(transactions.getTransaction(any())).thenReturn(new SimpleTransactionStatus());
    when(planner.plan(studentId, course, 3))
        .thenReturn(
            List.of(
                new PlannedSlot(first, 1), new PlannedSlot(second, 3), new PlannedSlot(third, 4)));
    var sources =
        List.of(
            source(first, "Seed dispersal"),
            source(second, "Plant tissue"),
            source(third, "Water cycle"));
    when(lessons.publishedSources(course)).thenReturn(sources);
  }

  @Test
  void cancelsAtTheDeadlineAndKeepsBankQuestions() throws Exception {
    var bank = UUID.randomUUID();
    when(questions.nearestUnattempted(eq(first), eq(studentId), eq(1), any()))
        .thenReturn(List.of(bank));
    when(questions.stillUnattempted(List.of(bank), studentId)).thenReturn(List.of(bank));
    var view = mock(SessionView.class);
    when(writer.createAdaptive(studentId, course, List.of(bank))).thenReturn(view);
    @SuppressWarnings("unchecked")
    Future<GenerationResult> timedOut = mock(Future.class);
    when(timedOut.get(anyLong(), eq(TimeUnit.NANOSECONDS))).thenThrow(new TimeoutException());
    when(executor.submit(ArgumentMatchers.<Callable<GenerationResult>>any())).thenReturn(timedOut);

    assertThat(service.start(student, course, null, 3)).isSameAs(view);

    verify(timedOut).cancel(true);
    verify(executor).submit(ArgumentMatchers.<Callable<GenerationResult>>any());
    var order = inOrder(timedOut, transactions, writer);
    order.verify(timedOut).cancel(true);
    order.verify(transactions).getTransaction(any());
    order.verify(writer).createAdaptive(studentId, course, List.of(bank));
  }

  @Test
  void stopsAfterTwoTopicsAndConflictsWhenNoQuestionSurvives() {
    when(generator.generate(any())).thenThrow(new IllegalStateException("Unavailable"));
    doAnswer(
            invocation -> {
              Callable<GenerationResult> task = invocation.getArgument(0);
              try {
                return CompletableFuture.completedFuture(task.call());
              } catch (Exception failure) {
                return CompletableFuture.failedFuture(failure);
              }
            })
        .when(executor)
        .submit(ArgumentMatchers.<Callable<GenerationResult>>any());

    assertThatThrownBy(() -> service.start(student, course, null, 3))
        .isInstanceOf(ConflictException.class);

    verify(generator, times(2)).generate(any());
    verifyNoInteractions(writer);
  }

  @Test
  void keepsBankQuestionsWhenGenerationExecutorRejectsWork() {
    var bank = UUID.randomUUID();
    when(questions.nearestUnattempted(eq(first), eq(studentId), eq(1), any()))
        .thenReturn(List.of(bank));
    when(questions.stillUnattempted(List.of(bank), studentId)).thenReturn(List.of(bank));
    var view = mock(SessionView.class);
    when(writer.createAdaptive(studentId, course, List.of(bank))).thenReturn(view);
    when(executor.submit(ArgumentMatchers.<Callable<GenerationResult>>any()))
        .thenThrow(new TaskRejectedException("Executor full"));

    assertThat(service.start(student, course, null, 3)).isSameAs(view);

    verifyNoInteractions(generator);
  }

  @Test
  void rejectsAnExplicitTopicBeforePlanning() {
    assertThatThrownBy(() -> service.start(student, course, first, 3))
        .isInstanceOf(ValidationException.class);
    verifyNoInteractions(planner, executor, transactions);
  }

  private LessonRef source(UUID topic, String name) {
    UUID id = UUID.randomUUID();
    when(indexes.isIndexed(eq(id), anyInt())).thenReturn(true);
    when(courses.findTopic(topic)).thenReturn(Optional.of(new TopicRef(topic, course, name, 1)));
    return new LessonRef(id, course, topic, name, LessonStatus.PUBLISHED, 1);
  }
}
