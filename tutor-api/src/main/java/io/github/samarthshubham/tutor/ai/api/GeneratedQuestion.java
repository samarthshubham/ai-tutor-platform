package io.github.samarthshubham.tutor.ai.api;

import com.fasterxml.jackson.annotation.JsonIgnore;
import java.util.List;
import java.util.UUID;

public record GeneratedQuestion(
    String stem,
    QuestionType type,
    List<String> options,
    Integer correctOption,
    String referenceAnswer,
    List<RubricItem> rubric,
    List<UUID> sourceChunkIds,
    @JsonIgnore float[] stemEmbedding) {

  public GeneratedQuestion(
      String stem,
      QuestionType type,
      List<String> options,
      Integer correctOption,
      String referenceAnswer,
      List<RubricItem> rubric,
      List<UUID> sourceChunkIds) {
    this(stem, type, options, correctOption, referenceAnswer, rubric, sourceChunkIds, null);
  }

  public GeneratedQuestion withStemEmbedding(float[] embedding) {
    return new GeneratedQuestion(
        stem, type, options, correctOption, referenceAnswer, rubric, sourceChunkIds, embedding);
  }
}
