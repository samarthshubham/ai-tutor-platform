package io.github.samarthshubham.tutor.ai.api;

import java.util.UUID;

public interface QuestionStemEmbedder {
  float[] embed(UUID userId, String stem);
}
