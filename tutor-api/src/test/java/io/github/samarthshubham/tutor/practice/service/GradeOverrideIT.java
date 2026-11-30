package io.github.samarthshubham.tutor.practice.service;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import io.github.samarthshubham.tutor.support.TestJwt;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class GradeOverrideIT extends GradingScenario {
  private final String tutor = TestJwt.bearer("tutor-" + UUID.randomUUID(), "TUTOR");

  @BeforeEach
  void assignTutor() throws Exception {
    var tutorId = field(request(tutor, get("/api/me"), null), "$.id");
    var admin = TestJwt.bearer("admin-" + UUID.randomUUID(), "ADMIN");
    request(
            admin,
            post("/api/tutor-assignments"),
            """
            {"tutorId":"%s","studentId":"%s"}
            """
                .formatted(tutorId, studentId))
        .andExpect(status().isCreated());
  }

  @Test
  void tutorAddsHumanGradePreservesHistoryAndUpdatesAverage() throws Exception {
    request(student, post(path(mcq) + "/submit"), "{\"selectedOption\":0}")
        .andExpect(status().isAccepted());
    submitWritten();
    awaitStatus("GRADED");

    request(
            tutor,
            post(path(written) + "/grade-override"),
            """
            {"score":86,"feedback":"Your explanation connects light to the energy plants store."}
            """)
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.source").value("HUMAN"))
        .andExpect(jsonPath("$.graderName").isNotEmpty());
    request(tutor, get(path(written)), null)
        .andExpect(jsonPath("$.grade.score").value(86))
        .andExpect(jsonPath("$.grades[1].source").value("AI"));
    request(student, get("/api/practice-sessions/" + session), null)
        .andExpect(jsonPath("$.averageScore").value(93));
  }

  @Test
  void rejectsMissingFeedbackDraftOverridesAndUnassignedTutors() throws Exception {
    var override = path(written) + "/grade-override";
    request(tutor, post(override), "{\"score\":86}").andExpect(status().isBadRequest());
    var body = "{\"score\":86,\"feedback\":\"Explain how the light is used.\"}";
    request(tutor, post(override), body).andExpect(status().isConflict());
    var outsider = TestJwt.bearer("outsider-" + UUID.randomUUID(), "TUTOR");
    request(outsider, post(override), body).andExpect(status().isNotFound());
  }

  @Test
  void retriesOnlyFailedGrades() throws Exception {
    var retry = path(written) + "/regrade";
    request(tutor, post(retry), null).andExpect(status().isConflict());
    jdbc.update(
        "update attempt set status='GRADING_FAILED',submitted_at=now(),answer_text='Leaves need light.' where id=?::uuid",
        written);
    request(tutor, post(retry), null)
        .andExpect(status().isAccepted())
        .andExpect(jsonPath("$.status").value("GRADING"));
    awaitStatus("GRADED");
    request(tutor, post(retry), null).andExpect(status().isConflict());
  }
}
