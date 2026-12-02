package io.github.samarthshubham.tutor.ai.api;

import java.util.List;

public sealed interface ChatChunk {
  record Token(String text) implements ChatChunk {}

  record Done(List<ChatSource> sources) implements ChatChunk {}
}
