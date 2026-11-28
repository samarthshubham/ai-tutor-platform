package io.github.samarthshubham.tutor.practice.web;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.identity.api.CurrentUserProvider;
import io.github.samarthshubham.tutor.identity.api.Role;
import io.github.samarthshubham.tutor.practice.service.SessionService;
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

@WebSliceTest(PracticeAssignmentController.class)
class PracticeAssignmentControllerTest {

  private static final UUID ID = UUID.randomUUID();

  @Autowired MockMvc mvc;
  @Autowired CurrentUserProvider users;
  @MockitoBean SessionService service;

  @BeforeEach
  void signIn() {
    when(users.currentUser()).thenReturn(new CurrentUser(ID, "tutor", Role.TUTOR, ID));
  }

  @Test
  void onlyTutorsAndTeachersMayAssign() {
    new AuthorizationMatrix(mvc, () -> assignment("\"" + ID + "\""))
        .expect(201, Role.TEACHER, Role.TUTOR)
        .expect(403, Role.ADMIN, Role.STUDENT, Role.PARENT)
        .verify(401);
  }

  @Test
  void requiresAtLeastOneQuestion() throws Exception {
    mvc.perform(assignment("").with(TestJwt.as(Role.TUTOR)))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.fields.questionIds").exists());
  }

  private MockHttpServletRequestBuilder assignment(String ids) {
    return post("/api/practice-assignments")
        .contentType(MediaType.APPLICATION_JSON)
        .content(
            """
            {"studentId":"%s","courseId":"%s","title":"Revision","questionIds":[%s]}
            """
                .formatted(ID, ID, ids));
  }
}
