package io.github.samarthshubham.tutor.ai.api;

import java.util.List;
import java.util.UUID;
import reactor.core.publisher.Flux;

public interface TutorChat {
  Flux<ChatChunk> reply(ChatTurn turn);

  List<ChatMessage> history(UUID conversationId);
}
