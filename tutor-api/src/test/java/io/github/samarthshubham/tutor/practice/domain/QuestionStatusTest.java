package io.github.samarthshubham.tutor.practice.domain;

import static io.github.samarthshubham.tutor.practice.domain.QuestionStatus.APPROVED;
import static io.github.samarthshubham.tutor.practice.domain.QuestionStatus.DRAFT;
import static io.github.samarthshubham.tutor.practice.domain.QuestionStatus.REJECTED;
import static io.github.samarthshubham.tutor.practice.domain.QuestionStatus.RETIRED;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import io.github.samarthshubham.tutor.common.api.ConflictException;
import org.junit.jupiter.api.Test;

class QuestionStatusTest {

  @Test
  void onlyTheDocumentedTransitionsAreAllowed() {
    for (var before : QuestionStatus.values()) {
      for (var after : QuestionStatus.values()) {
        boolean allowed =
            before == DRAFT && (after == APPROVED || after == REJECTED)
                || before == APPROVED && after == RETIRED;
        if (allowed) {
          assertThatCode(() -> before.requireTransition(after)).doesNotThrowAnyException();
        } else {
          assertThatThrownBy(() -> before.requireTransition(after))
              .isInstanceOf(ConflictException.class);
        }
      }
    }
  }

  @Test
  void onlyDraftAndApprovedCanBeEdited() {
    assertThatCode(DRAFT::requireEditable).doesNotThrowAnyException();
    assertThatCode(APPROVED::requireEditable).doesNotThrowAnyException();
    assertThatThrownBy(REJECTED::requireEditable).isInstanceOf(ConflictException.class);
    assertThatThrownBy(RETIRED::requireEditable).isInstanceOf(ConflictException.class);
  }
}
