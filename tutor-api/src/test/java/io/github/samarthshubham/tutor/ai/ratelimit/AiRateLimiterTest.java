package io.github.samarthshubham.tutor.ai.ratelimit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import io.github.samarthshubham.tutor.common.api.RateLimitedException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

class AiRateLimiterTest {
  private final Instant start = Instant.parse("2026-03-08T09:14:26.750Z");
  private final Clock clock = mock(Clock.class);
  private final InMemoryAiRateLimiter limiter = new InMemoryAiRateLimiter(clock, 20);
  private final UUID first = UUID.randomUUID();
  private final UUID second = UUID.randomUUID();

  @Test
  void onlyTheFirstTwentyParallelRequestsFitInOneWindow() {
    when(clock.instant()).thenReturn(start);
    var allowed = new AtomicInteger();
    IntStream.range(0, 40)
        .parallel()
        .forEach(i -> {
          try {
            limiter.check(first);
            allowed.incrementAndGet();
          } catch (RateLimitedException ignored) {
            // Rejected requests share the first request's window.
          }
        });
    assertThat(allowed.get()).isEqualTo(20);
    limiter.check(second);
    when(clock.instant()).thenReturn(start.plusMillis(59_500));
    assertThatExceptionOfType(RateLimitedException.class)
        .isThrownBy(() -> limiter.check(first))
        .satisfies(error -> assertThat(error.retryAfter()).isEqualTo(Duration.ofSeconds(1)));
    when(clock.instant()).thenReturn(start.plusSeconds(60));
    limiter.check(first);
  }

  @Test
  void cleanupDropsExpiredWindowsAndKeepsLiveOnes() {
    when(clock.instant()).thenReturn(start);
    limiter.check(first);
    when(clock.instant()).thenReturn(start.plusSeconds(45));
    limiter.check(second);
    when(clock.instant()).thenReturn(start.plusSeconds(60));
    limiter.removeExpiredWindows();
    assertThat(limiter.activeWindows()).isEqualTo(1);
    limiter.check(first);
    assertThat(limiter.activeWindows()).isEqualTo(2);
  }
}
