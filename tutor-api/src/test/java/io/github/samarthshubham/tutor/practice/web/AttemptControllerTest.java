package io.github.samarthshubham.tutor.practice.web;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.identity.api.CurrentUserProvider;
import io.github.samarthshubham.tutor.identity.api.Role;
import io.github.samarthshubham.tutor.practice.service.GradeOverrideService;
import io.github.samarthshubham.tutor.practice.service.SessionService;
import io.github.samarthshubham.tutor.practice.service.SubmitService;
import io.github.samarthshubham.tutor.support.AuthorizationMatrix;
import io.github.samarthshubham.tutor.support.TestJwt;
import io.github.samarthshubham.tutor.support.WebSliceTest;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

@WebSliceTest(AttemptController.class)
class AttemptControllerTest {

  private static final UUID ID = UUID.randomUUID();

  @Autowired MockMvc mvc;
  @Autowired CurrentUserProvider users;
  @MockitoBean SessionService service;
  @MockitoBean SubmitService submissions;
  @MockitoBean GradeOverrideService overrides;

  @Test
  void allRolesCanReadAndOnlyStudentsCanSubmit() {
    new AuthorizationMatrix(mvc, () -> MockMvcRequestBuilders.get("/api/attempts/" + ID))
        .expect(200, Role.values())
        .verify(401);
    new AuthorizationMatrix(
            mvc,
            () ->
                MockMvcRequestBuilders.post("/api/attempts/" + ID + "/submit")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{}"))
        .expect(202, Role.STUDENT)
        .expect(403, Role.ADMIN, Role.TEACHER, Role.TUTOR, Role.PARENT)
        .verify(401);
  }

  @Test
  void authorizesGradeOverrideAndRegradeByRole() {
    var path = "/api/attempts/" + ID;
    new AuthorizationMatrix(
            mvc,
            () ->
                MockMvcRequestBuilders.post(path + "/grade-override")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"score\":86,\"feedback\":\"Explain what light supplies.\"}"))
        .expect(200, Role.TEACHER, Role.TUTOR)
        .expect(403, Role.ADMIN, Role.STUDENT, Role.PARENT)
        .verify(401);
    new AuthorizationMatrix(mvc, () -> MockMvcRequestBuilders.post(path + "/regrade"))
        .expect(202, Role.ADMIN, Role.TEACHER, Role.TUTOR)
        .expect(403, Role.STUDENT, Role.PARENT)
        .verify(401);
  }

  @BeforeEach
  void signIn() {
    when(users.currentUser()).thenReturn(new CurrentUser(ID, "student", Role.STUDENT, ID));
  }

  @Test
  void onlyStudentsMaySaveDrafts() {
    new AuthorizationMatrix(mvc, () -> draft("First draft", 0))
        .expect(200, Role.STUDENT)
        .expect(403, Role.ADMIN, Role.TEACHER, Role.TUTOR, Role.PARENT)
        .verify(401);
  }

  @Test
  void checksDraftAndOptionBounds() throws Exception {
    mvc.perform(draft("q".repeat(10_001), 4).with(TestJwt.as(Role.STUDENT)))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.fields.draftText").exists())
        .andExpect(jsonPath("$.fields.selectedOption").exists());
  }

  private MockHttpServletRequestBuilder draft(String text, int option) {
    return put("/api/attempts/" + ID + "/draft")
        .contentType(MediaType.APPLICATION_JSON)
        .content(
            """
            {"draftText":"%s","selectedOption":%d}
            """
                .formatted(text, option));
  }
}
