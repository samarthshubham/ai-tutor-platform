package io.github.samarthshubham.tutor.ai.api;

import java.util.UUID;

public interface AiRateLimiter {
  void check(UUID userId);
}
