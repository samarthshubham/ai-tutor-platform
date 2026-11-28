package io.github.samarthshubham.tutor.ai.api;

public interface AnswerGrader {
  GradingResult grade(GradingRequest request);
}
