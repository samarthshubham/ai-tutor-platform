package io.github.samarthshubham.tutor.practice.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import io.github.samarthshubham.tutor.common.api.NotFoundException;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.identity.api.CurrentUserProvider;
import io.github.samarthshubham.tutor.identity.api.Role;
import io.github.samarthshubham.tutor.practice.service.AdaptiveSessionService;
import io.github.samarthshubham.tutor.practice.service.PracticeDeletion;
import io.github.samarthshubham.tutor.practice.service.SessionEventPublisher;
import io.github.samarthshubham.tutor.practice.service.SessionService;
import io.github.samarthshubham.tutor.practice.service.SubmitService;
import io.github.samarthshubham.tutor.support.AuthorizationMatrix;
import io.github.samarthshubham.tutor.support.TestJwt;
import io.github.samarthshubham.tutor.support.WebSliceTest;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

@WebSliceTest(PracticeSessionController.class)
class PracticeSessionControllerTest {

  private static final String PATH = "/api/practice-sessions";
  private static final UUID ID = UUID.randomUUID();

  @Autowired MockMvc mvc;
  @Autowired CurrentUserProvider users;
  @MockitoBean SessionService service;
  @MockitoBean AdaptiveSessionService adaptive;
  @MockitoBean SubmitService submissions;
  @MockitoBean SessionEventPublisher events;
  @MockitoBean PracticeDeletion deletion;

  @Test
  void onlyAdminsCanDeleteSession() {
    new AuthorizationMatrix(mvc, () -> delete(PATH + "/" + ID))
        .expect(204, Role.ADMIN)
        .expect(403, Role.TEACHER, Role.TUTOR, Role.STUDENT, Role.PARENT)
        .verify(401);
  }

  @Test
  void onlyStudentsCanSubmitSession() {
    new AuthorizationMatrix(mvc, () -> post(PATH + "/" + ID + "/submit"))
        .expect(202, Role.STUDENT)
        .expect(403, Role.ADMIN, Role.TEACHER, Role.TUTOR, Role.PARENT)
        .verify(401);
  }

  @Test
  void streamReturnsNotFoundToAllRolesExceptTheOwningStudent() {
    when(events.open(any(), any()))
        .thenAnswer(invocation -> {
          CurrentUser caller = invocation.getArgument(0);
          if (caller.role() != Role.STUDENT) throw new NotFoundException("Session not found");
          return null;
        });
    when(users.currentUser())
        .thenAnswer(invocation ->
            new CurrentUser(
                ID,
                "caller",
                org.springframework.security.core.context.SecurityContextHolder.getContext()
                    .getAuthentication()
                    .getAuthorities()
                    .stream()
                    .map(a -> Role.valueOf(a.getAuthority().substring(5)))
                    .findFirst()
                    .orElseThrow(),
                ID));
    new AuthorizationMatrix(mvc, () -> get(PATH + "/" + ID + "/events"))
        .expect(200, Role.STUDENT)
        .expect(404, Role.ADMIN, Role.TEACHER, Role.TUTOR, Role.PARENT)
        .verify(401);
  }

  @BeforeEach
  void signIn() {
    when(users.currentUser()).thenReturn(new CurrentUser(ID, "student", Role.STUDENT, ID));
  }

  @Test
  void allRolesCanReadAndOnlyStudentsCanStart() {
    for (var path : List.of(PATH, PATH + "/" + ID)) {
      new AuthorizationMatrix(mvc, () -> get(path)).expect(200, Role.values()).verify(401);
    }
    new AuthorizationMatrix(mvc, () -> start(1))
        .expect(201, Role.STUDENT)
        .expect(403, Role.ADMIN, Role.TEACHER, Role.TUTOR, Role.PARENT)
        .verify(401);
  }

  @Test
  void validatesQuestionCountAndPageSize() throws Exception {
    mvc.perform(start(11).with(TestJwt.as(Role.STUDENT)))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.fields.questionCount").exists());
    mvc.perform(get(PATH).param("size", "101").with(TestJwt.as(Role.TEACHER)))
        .andExpect(status().isBadRequest());
  }

  private MockHttpServletRequestBuilder start(int count) {
    return post(PATH)
        .contentType(MediaType.APPLICATION_JSON)
        .content(
            """
            {"courseId":"%s","topicId":"%s","mode":"SELF","questionCount":%d}
            """
                .formatted(ID, ID, count));
  }
}
