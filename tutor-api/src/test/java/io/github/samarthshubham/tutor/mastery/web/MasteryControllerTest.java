package io.github.samarthshubham.tutor.mastery.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.identity.api.CurrentUserProvider;
import io.github.samarthshubham.tutor.identity.api.Role;
import io.github.samarthshubham.tutor.mastery.service.MasteryResponse;
import io.github.samarthshubham.tutor.mastery.service.MasteryService;
import io.github.samarthshubham.tutor.support.AuthorizationMatrix;
import io.github.samarthshubham.tutor.support.TestJwt;
import io.github.samarthshubham.tutor.support.WebSliceTest;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebSliceTest(MasteryController.class)
class MasteryControllerTest {
  @Autowired MockMvc mvc;
  @Autowired CurrentUserProvider currentUser;
  @MockitoBean MasteryService mastery;

  private final UUID student = UUID.randomUUID();
  private final UUID course = UUID.randomUUID();

  @BeforeEach
  void stubUser() {
    when(currentUser.currentUser())
        .thenReturn(new CurrentUser(student, "kc", Role.STUDENT, UUID.randomUUID()));
  }

  @Test
  void permitsAllAuthenticatedRolesToRequestMastery() {
    new AuthorizationMatrix(mvc, () -> get(path()).param("courseId", course.toString()))
        .expect(200, Role.values())
        .verify(401);
  }

  @Test
  void returnsTheMasteryShapeForTheRequestedStudentAndCourse() throws Exception {
    var topicId = UUID.randomUUID();
    when(mastery.get(any(), eq(student), eq(course)))
        .thenReturn(
            List.of(
                new MasteryResponse(
                    topicId,
                    "Plant energy",
                    0.68,
                    MasteryResponse.Band.DEVELOPING,
                    2,
                    Instant.parse("2026-11-19T09:36:00Z"))));
    mvc.perform(get(path()).param("courseId", course.toString()).with(TestJwt.as(Role.STUDENT)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].topicId").value(topicId.toString()))
        .andExpect(jsonPath("$[0].topicName").value("Plant energy"))
        .andExpect(jsonPath("$[0].mastery").value(0.68))
        .andExpect(jsonPath("$[0].band").value("DEVELOPING"))
        .andExpect(jsonPath("$[0].attempts").value(2))
        .andExpect(jsonPath("$[0].updatedAt").value("2026-11-19T09:36:00Z"));
  }

  private String path() {
    return "/api/students/" + student + "/mastery";
  }
}
