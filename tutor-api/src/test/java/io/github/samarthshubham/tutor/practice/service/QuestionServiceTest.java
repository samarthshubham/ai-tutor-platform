package io.github.samarthshubham.tutor.practice.service;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import io.github.samarthshubham.tutor.ai.api.QuestionStemEmbedder;
import io.github.samarthshubham.tutor.ai.api.QuestionType;
import io.github.samarthshubham.tutor.common.api.ConflictException;
import io.github.samarthshubham.tutor.common.api.ValidationException;
import io.github.samarthshubham.tutor.course.api.CourseAccess;
import io.github.samarthshubham.tutor.course.api.CourseQuery;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.identity.api.Role;
import io.github.samarthshubham.tutor.practice.domain.QuestionRepository;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.dao.OptimisticLockingFailureException;

class QuestionServiceTest {

  private static final UUID ID = UUID.randomUUID();
  private static final CurrentUser TEACHER = new CurrentUser(ID, "teacher", Role.TEACHER, ID);
  private static final String STEM = "Why do shadows change length during a day?";
  private final QuestionStore store = mock(QuestionStore.class);
  private final QuestionStemEmbedder embedder = mock(QuestionStemEmbedder.class);
  private final QuestionService service =
      new QuestionService(
          mock(QuestionRepository.class),
          store,
          mock(CourseAccess.class),
          mock(CourseQuery.class),
          embedder);

  @Test
  void checksScopeThenEmbedsThenStoresManualQuestion() {
    var input = content(STEM);
    var embedding = new float[] {1f};
    when(embedder.embed(TEACHER.id(), STEM)).thenReturn(embedding);
    service.create(TEACHER, input);

    var ordered = inOrder(store, embedder);
    ordered.verify(store).checkCreation(TEACHER, ID, ID, null);
    ordered.verify(embedder).embed(TEACHER.id(), STEM);
    ordered.verify(store).create(eq(TEACHER), eq(input), any(), eq(embedding));
  }

  @Test
  void sharedValidationReturnsFieldProblemsBeforeEmbedding() {
    var invalid =
        new QuestionContent(
            ID, ID, null, QuestionType.MCQ, 1, "Short", List.of("A", "A", "B", "C"), 4, null, null);
    assertThatThrownBy(() -> service.create(TEACHER, invalid))
        .isInstanceOfSatisfying(
            ValidationException.class,
            error ->
                org.assertj.core.api.Assertions.assertThat(error.fields().keySet())
                    .containsExactlyInAnyOrder("stem", "options", "correctOption"));
    verifyNoInteractions(embedder);
  }

  @Test
  void anUnchangedStemKeepsItsVectorAndAConcurrentWriteConflicts() {
    var input = content(STEM);
    var snapshot = new QuestionStore.EditSnapshot(STEM, 3);
    when(store.editable(TEACHER, ID, input)).thenReturn(snapshot);
    when(store.edit(eq(TEACHER), eq(ID), eq(snapshot), eq(2), any(), isNull()))
        .thenThrow(new OptimisticLockingFailureException("changed"));
    assertThatThrownBy(() -> service.edit(TEACHER, ID, input))
        .isInstanceOf(ConflictException.class);
    verifyNoInteractions(embedder);
  }

  @Test
  void aChangedStemGetsANewEmbedding() {
    var input = content(STEM);
    var snapshot = new QuestionStore.EditSnapshot("Why does a shadow form?", 2);
    var embedding = new float[] {1f};
    when(store.editable(TEACHER, ID, input)).thenReturn(snapshot);
    when(embedder.embed(TEACHER.id(), STEM)).thenReturn(embedding);

    service.edit(TEACHER, ID, input);

    verify(store).edit(eq(TEACHER), eq(ID), eq(snapshot), eq(2), any(), eq(embedding));
  }

  private static QuestionContent content(String stem) {
    return new QuestionContent(
        ID,
        ID,
        null,
        QuestionType.MCQ,
        2,
        stem,
        List.of("Sun angle", "Temperature", "Wind", "Humidity"),
        0,
        null,
        null);
  }
}
