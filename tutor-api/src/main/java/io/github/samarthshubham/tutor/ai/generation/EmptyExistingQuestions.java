package io.github.samarthshubham.tutor.ai.generation;

import io.github.samarthshubham.tutor.ai.api.ExistingQuestions;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Fallback;
import org.springframework.stereotype.Component;

@Fallback
@Component
class EmptyExistingQuestions implements ExistingQuestions {

  @Override
  public List<float[]> stemEmbeddings(UUID courseId, String topicName) {
    return List.of();
  }
}
