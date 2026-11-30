package io.github.samarthshubham.tutor.practice.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import io.github.samarthshubham.tutor.support.TestJwt;
import java.time.Duration;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.MediaType;

class GradingEventsIT extends GradingScenario {
  @Test
  void replaysExistingGradeThenDeliversTheLastGradeAndCloses() throws Exception {
    request(student, post(path(mcq) + "/submit"), "{\"selectedOption\":0}")
        .andExpect(status().isAccepted());
    var stream =
        request(student, get(events()).accept(MediaType.TEXT_EVENT_STREAM), null)
            .andExpect(
                org.springframework.test.web.servlet.result.MockMvcResultMatchers.request()
                    .asyncStarted())
            .andReturn();
    assertThat(stream.getResponse().getContentAsString())
        .contains("event:attempt-graded", mcq)
        .doesNotContain(written, "event:session-graded");

    submitWritten();
    await()
        .atMost(Duration.ofSeconds(15))
        .untilAsserted(() ->
            assertThat(stream.getResponse().getContentAsString()).contains("event:session-graded"));
    stream.getAsyncResult(15_000);
    mvc.perform(asyncDispatch(stream)).andExpect(status().isOk());
    assertThat(stream.getResponse().getContentAsString())
        .matches("(?s).*" + mcq + ".*" + written + ".*event:session-graded.*" + session + ".*");
  }

  @Test
  void replaysBothGradesBeforeTerminatingACompletedSession() throws Exception {
    request(student, post(path(mcq) + "/submit"), "{\"selectedOption\":0}")
        .andExpect(status().isAccepted());
    submitWritten();
    awaitStatus("GRADED");

    var stream =
        request(student, get(events()).accept(MediaType.TEXT_EVENT_STREAM), null)
            .andExpect(
                org.springframework.test.web.servlet.result.MockMvcResultMatchers.request()
                    .asyncStarted())
            .andReturn();
    mvc.perform(asyncDispatch(stream)).andExpect(status().isOk());
    assertThat(stream.getResponse().getContentAsString())
        .matches("(?s).*" + mcq + ".*" + written + ".*event:session-graded.*" + session + ".*");
  }

  @ParameterizedTest
  @ValueSource(strings = {"STUDENT", "PARENT"})
  void hidesStreamFromAnyoneExceptItsStudent(String role) throws Exception {
    var outsider = TestJwt.bearer("outsider-" + UUID.randomUUID(), role);
    request(outsider, get(events()).accept(MediaType.TEXT_EVENT_STREAM), null)
        .andExpect(status().isNotFound());
  }

  private String events() {
    return "/api/practice-sessions/" + session + "/events";
  }
}
