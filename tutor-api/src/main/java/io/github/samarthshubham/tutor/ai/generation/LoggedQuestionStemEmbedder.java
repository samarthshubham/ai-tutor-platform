package io.github.samarthshubham.tutor.ai.generation;

import io.github.samarthshubham.tutor.ai.api.AiFeature;
import io.github.samarthshubham.tutor.ai.api.InvalidModelOutputException;
import io.github.samarthshubham.tutor.ai.api.QuestionStemEmbedder;
import io.github.samarthshubham.tutor.ai.api.TextEmbedder;
import io.github.samarthshubham.tutor.ai.log.AiCallLogger;
import io.github.samarthshubham.tutor.common.api.AiUnavailableException;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
class LoggedQuestionStemEmbedder implements QuestionStemEmbedder {

  private final TextEmbedder embedder;
  private final AiCallLogger logger;

  LoggedQuestionStemEmbedder(TextEmbedder embedder, AiCallLogger logger) {
    this.embedder = embedder;
    this.logger = logger;
  }

  @Override
  public float[] embed(UUID userId, String stem) {
    try {
      return logger.recordEmbedding(
          AiFeature.QUESTION_GEN,
          userId,
          () -> {
            float[] vector = embedder.embed(stem);
            if (!DuplicateFilter.valid(vector)) {
              throw new InvalidModelOutputException("Unexpected question embedding");
            }
            return vector;
          });
    } catch (InvalidModelOutputException e) {
      throw new AiUnavailableException("The model returned an invalid embedding", e);
    }
  }
}
