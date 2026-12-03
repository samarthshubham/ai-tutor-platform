package io.github.samarthshubham.tutor.ai.generation;

import io.github.samarthshubham.tutor.ai.api.AiFeature;
import io.github.samarthshubham.tutor.ai.api.ExistingQuestions;
import io.github.samarthshubham.tutor.ai.api.GeneratedQuestion;
import io.github.samarthshubham.tutor.ai.api.GenerationRequest;
import io.github.samarthshubham.tutor.ai.api.InvalidModelOutputException;
import io.github.samarthshubham.tutor.ai.embedding.CosineSimilarity;
import io.github.samarthshubham.tutor.ai.log.AiCallLogger;
import java.util.ArrayList;
import java.util.List;
import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
class DuplicateFilter {

  private final ExistingQuestions existing;
  private final EmbeddingModel embeddings;
  private final AiCallLogger logger;
  private final double threshold;

  DuplicateFilter(
      ExistingQuestions existing,
      EmbeddingModel embeddings,
      AiCallLogger logger,
      @Value("${tutor.ai.generation.duplicate-threshold:0.92}") double threshold) {
    if (!Double.isFinite(threshold) || threshold < 0 || threshold > 1) {
      throw new IllegalArgumentException("Duplicate threshold must be between 0 and 1");
    }
    this.existing = existing;
    this.embeddings = embeddings;
    this.logger = logger;
    this.threshold = threshold;
  }

  Result removeDuplicates(List<GeneratedQuestion> questions, GenerationRequest request) {
    List<float[]> seen =
        new ArrayList<>(existing.stemEmbeddings(request.courseId(), request.topicName()));
    List<String> stems = questions.stream().map(GeneratedQuestion::stem).toList();
    List<float[]> vectors =
        logger.recordEmbedding(AiFeature.QUESTION_GEN, request.userId(), () -> embed(stems));
    List<GeneratedQuestion> kept = new ArrayList<>();
    for (int index = 0; index < questions.size(); index++) {
      float[] vector = vectors.get(index);
      if (seen.stream().noneMatch(other -> CosineSimilarity.between(vector, other) >= threshold)) {
        kept.add(questions.get(index).withStemEmbedding(vector));
        seen.add(vector);
      }
    }
    return new Result(List.copyOf(kept), questions.size() - kept.size());
  }

  private List<float[]> embed(List<String> stems) {
    List<float[]> vectors = embeddings.embed(stems);
    if (vectors.size() != stems.size() || vectors.stream().anyMatch(vector -> !valid(vector))) {
      throw new InvalidModelOutputException("Unexpected question embedding");
    }
    return vectors;
  }

  static boolean valid(float[] vector) {
    if (vector == null || vector.length != 768) {
      return false;
    }
    boolean nonzero = false;
    for (float value : vector) {
      if (!Float.isFinite(value)) {
        return false;
      }
      nonzero |= value != 0;
    }
    return nonzero;
  }

  record Result(List<GeneratedQuestion> questions, int skippedDuplicates) {}
}
