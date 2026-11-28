package io.github.samarthshubham.tutor.practice.web;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.identity.api.CurrentUserProvider;
import io.github.samarthshubham.tutor.identity.api.Role;
import io.github.samarthshubham.tutor.practice.service.QuestionService;
import io.github.samarthshubham.tutor.support.AuthorizationMatrix;
import io.github.samarthshubham.tutor.support.TestJwt;
import io.github.samarthshubham.tutor.support.WebSliceTest;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

@WebSliceTest(QuestionController.class)
class QuestionControllerTest {

  private static final String PATH = "/api/questions";
  private static final UUID ID = UUID.randomUUID();
  private static final String ITEM = PATH + "/" + ID;
  private static final String CONTENT =
      """
      {"type":"MCQ","difficulty":3,"stem":"Which part of a plant absorbs water?",
       "options":["Leaf","Root","Flower","Fruit"],"correctOption":1}
      """;

  @Autowired MockMvc mvc;
  @Autowired CurrentUserProvider currentUserProvider;
  @MockitoBean QuestionService questions;

  @BeforeEach
  void authenticate() {
    when(currentUserProvider.currentUser())
        .thenReturn(new CurrentUser(ID, "teacher", Role.TEACHER, ID));
  }

  @Test
  void onlyStaffCanReadAndOnlyTeachersCanWrite() {
    for (var path : List.of(PATH, ITEM)) {
      new AuthorizationMatrix(mvc, () -> get(path))
          .expect(200, Role.ADMIN, Role.TEACHER, Role.TUTOR)
          .expect(403, Role.STUDENT, Role.PARENT)
          .verify(401);
    }
    teachersOnly(201, () -> json(post(PATH), CONTENT));
    teachersOnly(200, () -> json(put(ITEM), CONTENT));
    teachersOnly(200, () -> post(ITEM + "/approve"));
    teachersOnly(200, () -> json(post(ITEM + "/reject"), "{\"reason\":\"Ambiguous wording\"}"));
    teachersOnly(200, () -> post(ITEM + "/retire"));
  }

  @Test
  void rejectRequiresNonBlankReasonAndListEnforcesPagingBounds() throws Exception {
    mvc.perform(json(post(ITEM + "/reject"), "{\"reason\":\"  \"}").with(TestJwt.as(Role.TEACHER)))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.fields.reason").exists());
    mvc.perform(get(PATH).param("size", "101").with(TestJwt.as(Role.TUTOR)))
        .andExpect(status().isBadRequest());
  }

  private void teachersOnly(int success, Supplier<MockHttpServletRequestBuilder> request) {
    new AuthorizationMatrix(mvc, request)
        .expect(success, Role.TEACHER)
        .expect(403, Role.ADMIN, Role.TUTOR, Role.STUDENT, Role.PARENT)
        .verify(401);
  }

  private static MockHttpServletRequestBuilder json(
      MockHttpServletRequestBuilder request, String body) {
    return request.contentType(MediaType.APPLICATION_JSON).content(body);
  }
}
