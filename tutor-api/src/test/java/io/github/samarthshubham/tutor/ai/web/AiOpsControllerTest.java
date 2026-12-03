package io.github.samarthshubham.tutor.ai.web;

import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import io.github.samarthshubham.tutor.ai.api.AiFeature;
import io.github.samarthshubham.tutor.ai.api.AiRateLimiter;
import io.github.samarthshubham.tutor.ai.log.AiCallOutcome;
import io.github.samarthshubham.tutor.common.api.AiUnavailableException;
import io.github.samarthshubham.tutor.common.api.PageResponse;
import io.github.samarthshubham.tutor.common.api.RateLimitedException;
import io.github.samarthshubham.tutor.identity.api.CurrentUserProvider;
import io.github.samarthshubham.tutor.identity.api.Role;
import io.github.samarthshubham.tutor.support.TestJwt;
import io.github.samarthshubham.tutor.support.WebSliceTest;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebSliceTest(AiOpsController.class)
class AiOpsControllerTest {

  @MockitoBean AiRateLimiter rateLimiter;
  @MockitoBean AiUsageService usage;
  @Autowired MockMvc mvc;
  @Autowired CurrentUserProvider principal;

  @MockitoBean AiOpsService service;

  @Test
  void pingReturnsProviderModelReplyAndLatency() throws Exception {
    when(service.ping()).thenReturn(new PingResponse("ollama", "llama3.2:3b", "pong", 812));

    mvc.perform(get("/api/ai/ping").with(TestJwt.as(Role.ADMIN)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.provider").value("ollama"))
        .andExpect(jsonPath("$.model").value("llama3.2:3b"))
        .andExpect(jsonPath("$.reply").value("pong"))
        .andExpect(jsonPath("$.latencyMs").value(812));
  }

  @Test
  void pingTimeoutReturns503AiUnavailable() throws Exception {
    when(service.ping()).thenThrow(new AiUnavailableException("The model timed out"));

    mvc.perform(get("/api/ai/ping").with(TestJwt.as(Role.ADMIN)))
        .andExpect(status().isServiceUnavailable())
        .andExpect(jsonPath("$.status").value(503))
        .andExpect(jsonPath("$.code").value("AI_UNAVAILABLE"))
        .andExpect(jsonPath("$.message").value("The model timed out"));
  }

  @Test
  void limitedPingSendsRetryAfterWithoutStartingModelWork() throws Exception {
    var userId = UUID.randomUUID();
    when(principal.currentUserId()).thenReturn(userId);
    doThrow(new RateLimitedException("AI request limit reached", Duration.ofSeconds(29)))
        .when(rateLimiter)
        .check(userId);

    mvc.perform(get("/api/ai/ping").with(TestJwt.as(Role.ADMIN)))
        .andExpect(status().isTooManyRequests())
        .andExpect(header().string("Retry-After", "29"))
        .andExpect(jsonPath("$.code").value("RATE_LIMITED"));
    verifyNoInteractions(service);
  }

  @Test
  void usageBindsInclusiveInstants() throws Exception {
    var from = Instant.parse("2026-03-08T00:00:00Z");
    var to = from.plus(Duration.ofDays(1));
    when(usage.usage(from, to))
        .thenReturn(List.of(new AiUsageResponse(AiFeature.CHAT, 5, 1, 70, 50, 250, 400)));
    mvc.perform(
            get("/api/ai/usage")
                .with(TestJwt.as(Role.ADMIN))
                .param("from", from.toString())
                .param("to", to.toString()))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].feature").value("CHAT"))
        .andExpect(jsonPath("$[0].p95LatencyMs").value(400));
  }

  @Test
  void callsBindsFiltersAndPageSize() throws Exception {
    when(usage.calls(AiFeature.GRADING, AiCallOutcome.TIMEOUT, 1, 9))
        .thenReturn(new PageResponse<>(List.of(), 1, 9, 0, 0));
    mvc.perform(
            get("/api/ai/calls")
                .with(TestJwt.as(Role.ADMIN))
                .param("feature", "GRADING")
                .param("outcome", "TIMEOUT")
                .param("page", "1")
                .param("size", "9"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.page").value(1))
        .andExpect(jsonPath("$.size").value(9));
    mvc.perform(get("/api/ai/calls").with(TestJwt.as(Role.ADMIN)).param("size", "101"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
  }

  @Test
  void embeddingReturnsDimensions() throws Exception {
    when(service.embed("some text"))
        .thenReturn(new EmbeddingCheckResponse("ollama", "nomic-embed-text", 768, 95));

    mvc.perform(
            post("/api/ai/embedding")
                .with(TestJwt.as(Role.ADMIN))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"text\":\"some text\"}"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.provider").value("ollama"))
        .andExpect(jsonPath("$.model").value("nomic-embed-text"))
        .andExpect(jsonPath("$.dimensions").value(768))
        .andExpect(jsonPath("$.latencyMs").value(95));
  }

  @Test
  void blankEmbeddingTextIsRejected() throws Exception {
    mvc.perform(
            post("/api/ai/embedding")
                .with(TestJwt.as(Role.ADMIN))
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"text\":\" \"}"))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
        .andExpect(jsonPath("$.fields.text").exists());
  }
}
