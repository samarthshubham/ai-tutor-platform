package io.github.samarthshubham.tutor.ai.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

import io.github.samarthshubham.tutor.ai.api.AiFeature;
import io.github.samarthshubham.tutor.ai.log.AiCallLogRepository;
import io.github.samarthshubham.tutor.ai.log.AiUsageTotals;
import io.github.samarthshubham.tutor.common.api.ValidationException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.Test;

class AiUsageServiceTest {
  private final Instant now = Instant.parse("2026-03-08T18:25:00Z");
  private final AiCallLogRepository repository = mock(AiCallLogRepository.class);
  private final AiUsageService service =
      new AiUsageService(repository, Clock.fixed(now, ZoneOffset.UTC));

  @Test
  void defaultsToSevenDaysEndingNowAndMapsGroupedRows() {
    when(repository.usage(now.minus(Duration.ofDays(7)), now))
        .thenReturn(List.of(new AiUsageTotals("SEARCH", 7, 2, 0, 0, 150, 340)));

    assertThat(service.usage(null, null))
        .containsExactly(new AiUsageResponse(AiFeature.SEARCH, 7, 2, 0, 0, 150, 340));
  }

  @Test
  void rejectsAReversedRangeWithoutQueryingTheLog() {
    assertThatThrownBy(() -> service.usage(now, now.minusSeconds(1)))
        .isInstanceOf(ValidationException.class);
    verifyNoInteractions(repository);
  }
}
