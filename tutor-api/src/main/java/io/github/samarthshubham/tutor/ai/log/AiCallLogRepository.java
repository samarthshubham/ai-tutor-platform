package io.github.samarthshubham.tutor.ai.log;

import io.github.samarthshubham.tutor.ai.api.AiFeature;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface AiCallLogRepository extends JpaRepository<AiCallLog, UUID> {

  @Query(
      value =
          """
          select feature, count(*), count(*) filter (where outcome <> 'OK'),
              coalesce(sum(prompt_tokens), 0), coalesce(sum(completion_tokens), 0),
              cast(round(percentile_cont(0.50) within group (order by latency_ms)) as bigint),
              cast(round(percentile_cont(0.95) within group (order by latency_ms)) as bigint)
          from ai_call_log
          where created_at >= :from and created_at <= :to
          group by feature
          order by feature
          """,
      nativeQuery = true)
  List<AiUsageTotals> usage(Instant from, Instant to);

  @Query(
      """
      select call from AiCallLog call
      where (:feature is null or call.feature = :feature)
          and (:outcome is null or call.outcome = :outcome)
      """)
  Page<AiCallLog> findCalls(AiFeature feature, AiCallOutcome outcome, Pageable pageable);
}
