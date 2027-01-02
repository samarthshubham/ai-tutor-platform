package io.github.samarthshubham.tutor.ai.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import io.github.samarthshubham.tutor.identity.api.Role;
import io.github.samarthshubham.tutor.support.IntegrationTest;
import io.github.samarthshubham.tutor.support.TestJwt;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;

class AiUsageIT extends IntegrationTest {
  @Autowired MockMvc mvc;
  @Autowired JdbcTemplate jdbc;

  private final UUID fixtureUser = UUID.randomUUID();

  @AfterEach
  void removeFixtures() {
    jdbc.update("delete from ai_call_log where user_id = ?", fixtureUser);
  }

  @Test
  void summarizesSqlPercentilesAndFiltersThePagedLog() throws Exception {
    int otherGradingTimeouts =
        jdbc.queryForObject(
            "select count(*) from ai_call_log where feature = 'GRADING' and outcome = 'TIMEOUT'",
            Integer.class);
    var time = Instant.parse("2030-09-25T04:12:00Z");
    insert(time, "CHAT_GUARD", "OK", 170, null, null);
    insert(time.plusSeconds(1), "GRADING", "OK", 100, 31, 13);
    insert(time.plusSeconds(2), "GRADING", "TIMEOUT", 200, null, null);
    insert(time.plusSeconds(3), "GRADING", "TIMEOUT", 300, 11, 7);
    insert(time.plusSeconds(4), "GRADING", "OK", 400, 29, 5);

    mvc.perform(
            get("/api/ai/usage")
                .with(TestJwt.as(Role.ADMIN))
                .param("from", time.toString())
                .param("to", time.plusSeconds(3).toString()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.length()").value(2))
        .andExpect(jsonPath("$[0].feature").value("CHAT_GUARD"))
        .andExpect(jsonPath("$[0].promptTokens").value(0))
        .andExpect(jsonPath("$[1].feature").value("GRADING"))
        .andExpect(jsonPath("$[1].calls").value(3))
        .andExpect(jsonPath("$[1].failures").value(2))
        .andExpect(jsonPath("$[1].promptTokens").value(42))
        .andExpect(jsonPath("$[1].completionTokens").value(20))
        .andExpect(jsonPath("$[1].p50LatencyMs").value(200))
        .andExpect(jsonPath("$[1].p95LatencyMs").value(290));

    jdbc.update(
        "update ai_call_log set error = ? where user_id = ? and latency_ms = 200",
        "java.net.SocketTimeoutException: Provider diagnostic text",
        fixtureUser);
    mvc.perform(
            get("/api/ai/calls")
                .with(TestJwt.as(Role.ADMIN))
                .param("page", "1")
                .param("size", "1")
                .param("feature", "GRADING")
                .param("outcome", "TIMEOUT"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.content[0].latencyMs").value(200))
        .andExpect(jsonPath("$.content[0].error").value("java.net.SocketTimeoutException"))
        .andExpect(jsonPath("$.content[0].promptTokens").isEmpty())
        .andExpect(jsonPath("$.page").value(1))
        .andExpect(jsonPath("$.totalElements").value(otherGradingTimeouts + 2));
  }

  private void insert(
      Instant time, String feature, String outcome, int latency, Integer input, Integer output) {
    jdbc.update(
        """
        insert into ai_call_log
          (id, feature, provider, model, user_id, latency_ms, outcome,
            prompt_tokens, completion_tokens, created_at)
        values (?, ?, 'fake', 'fake', ?, ?, ?, ?, ?, ?)
        """,
        UUID.randomUUID(),
        feature,
        fixtureUser,
        latency,
        outcome,
        input,
        output,
        Timestamp.from(time));
  }
}
