package io.github.samarthshubham.tutor.practice.web;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import io.github.samarthshubham.tutor.ai.api.AiRateLimiter;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.identity.api.CurrentUserProvider;
import io.github.samarthshubham.tutor.identity.api.Role;
import io.github.samarthshubham.tutor.practice.service.GenerationJobService;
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

@WebSliceTest(GenerationJobController.class)
class GenerationJobControllerTest {

  private static final String PATH = "/api/question-generation-jobs";
  private static final UUID ID = UUID.randomUUID();

  @MockitoBean AiRateLimiter rateLimiter;
  @Autowired MockMvc mvc;
  @Autowired CurrentUserProvider currentUserProvider;
  @MockitoBean GenerationJobService jobs;

  @BeforeEach
  void authenticate() {
    when(currentUserProvider.currentUser())
        .thenReturn(new CurrentUser(ID, "teacher", Role.TEACHER, ID));
  }

  @Test
  void teacherCanStartAndTeacherOrAdminCanRead() {
    new AuthorizationMatrix(mvc, () -> start(5))
        .expect(202, Role.TEACHER)
        .expect(403, Role.ADMIN, Role.TUTOR, Role.STUDENT, Role.PARENT)
        .verify(401);
    for (var path : List.of(PATH, PATH + "/" + ID)) {
      new AuthorizationMatrix(mvc, () -> get(path))
          .expect(200, Role.TEACHER, Role.ADMIN)
          .expect(403, Role.TUTOR, Role.STUDENT, Role.PARENT)
          .verify(401);
    }
  }

  @Test
  void rejectsCountOutsideBounds() throws Exception {
    mvc.perform(start(11).with(TestJwt.as(Role.TEACHER)))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.fields.count").exists());
  }

  private static MockHttpServletRequestBuilder start(int count) {
    return post(PATH)
        .contentType(MediaType.APPLICATION_JSON)
        .content(
            """
            {"lessonId":"%s","topicId":"%s","type":"MCQ","difficulty":3,"count":%d}
            """
                .formatted(ID, ID, count));
  }
}
