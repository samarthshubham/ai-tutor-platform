package io.github.samarthshubham.tutor.ai.ratelimit;

import io.github.samarthshubham.tutor.ai.api.AiRateLimiter;
import io.github.samarthshubham.tutor.common.api.RateLimitedException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
class InMemoryAiRateLimiter implements AiRateLimiter {
  private static final Duration WINDOW = Duration.ofMinutes(1);
  private final ConcurrentHashMap<UUID, Window> windows = new ConcurrentHashMap<>();
  private final Clock clock;
  private final int limit;

  InMemoryAiRateLimiter(Clock clock, @Value("${tutor.ai.rate-limit.per-minute:20}") int limit) {
    if (limit < 1) throw new IllegalArgumentException("AI rate limit must be positive");
    this.clock = clock;
    this.limit = limit;
  }

  @Override
  public void check(UUID userId) {
    windows.compute(
        userId,
        (id, window) -> {
          var now = clock.instant();
          if (window == null || !window.endsAt().isAfter(now)) {
            return new Window(now.plus(WINDOW), 1);
          }
          if (window.count() >= limit) {
            var remaining = Duration.between(now, window.endsAt());
            var seconds = remaining.toSeconds() + (remaining.getNano() > 0 ? 1 : 0);
            throw new RateLimitedException("AI request limit reached", Duration.ofSeconds(seconds));
          }
          return new Window(window.endsAt(), window.count() + 1);
        });
  }

  @Scheduled(fixedDelay = 60_000)
  void removeExpiredWindows() {
    var now = clock.instant();
    windows.entrySet().removeIf(entry -> !entry.getValue().endsAt().isAfter(now));
  }

  int activeWindows() {
    return windows.size();
  }

  private record Window(Instant endsAt, int count) {}
}
