package io.github.samarthshubham.tutor.ai.api;

import java.time.Instant;

public record ChatMessage(Role role, String text, Instant createdAt) {
  public enum Role {
    USER,
    ASSISTANT
  }
}
