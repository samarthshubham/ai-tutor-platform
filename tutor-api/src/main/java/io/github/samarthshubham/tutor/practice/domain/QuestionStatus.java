package io.github.samarthshubham.tutor.practice.domain;

import io.github.samarthshubham.tutor.common.api.ConflictException;

public enum QuestionStatus {
  DRAFT,
  APPROVED,
  REJECTED,
  RETIRED;

  public void requireEditable() {
    if (this != DRAFT && this != APPROVED) {
      throw new ConflictException("Only draft and approved questions can be edited");
    }
  }

  public void requireTransition(QuestionStatus next) {
    if (!(this == DRAFT && (next == APPROVED || next == REJECTED)
        || this == APPROVED && next == RETIRED)) {
      throw new ConflictException("The question cannot move to " + next + " from " + this);
    }
  }
}
