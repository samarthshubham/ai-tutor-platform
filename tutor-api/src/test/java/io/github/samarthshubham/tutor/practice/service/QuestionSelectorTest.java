package io.github.samarthshubham.tutor.practice.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import io.github.samarthshubham.tutor.common.api.ConflictException;
import io.github.samarthshubham.tutor.practice.domain.QuestionRepository;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;

class QuestionSelectorTest {

  private final QuestionRepository questions = mock(QuestionRepository.class);
  private final QuestionSelector selector = new QuestionSelector(questions);
  private final UUID topic = UUID.randomUUID();
  private final UUID student = UUID.randomUUID();
  private final PageRequest limit = PageRequest.ofSize(2);

  @Test
  void returnsOnlyFreshQuestionsWhileAnyRemain() {
    var fresh = UUID.randomUUID();
    when(questions.unattempted(topic, student, limit)).thenReturn(List.of(fresh));

    assertThat(selector.select(topic, student, 2)).containsExactly(fresh);
    verify(questions, never()).oldestAttempted(topic, student, limit);
  }

  @Test
  void fallsBackToTheOldestAttemptedQuestionsAfterExhaustion() {
    var oldest = UUID.randomUUID();
    var next = UUID.randomUUID();
    when(questions.oldestAttempted(topic, student, limit)).thenReturn(List.of(oldest, next));

    assertThat(selector.select(topic, student, 2)).containsExactly(oldest, next);
  }

  @Test
  void conflictsWhenThereAreNoApprovedQuestions() {
    assertThatThrownBy(() -> selector.select(topic, student, 2))
        .isInstanceOf(ConflictException.class)
        .hasMessage("This topic has no approved questions");
  }
}
