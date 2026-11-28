package io.github.samarthshubham.tutor.ai.api;

import java.util.List;
import java.util.UUID;

public interface ExistingQuestions {

  List<float[]> stemEmbeddings(UUID courseId, String topicName);
}
