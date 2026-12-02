package io.github.samarthshubham.tutor.mastery.chat;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import io.github.samarthshubham.tutor.ai.api.ChatChunk;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.identity.api.CurrentUserProvider;
import io.github.samarthshubham.tutor.identity.api.Role;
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
import reactor.core.publisher.Flux;

@WebSliceTest(ChatController.class)
class ChatControllerTest {
  private static final String CONVERSATIONS = "/api/chat/conversations";
  @Autowired MockMvc mvc;
  @Autowired CurrentUserProvider currentUser;
  @MockitoBean ChatService chat;
  private final String conversation = CONVERSATIONS + "/" + UUID.randomUUID();
  private final String messages = conversation + "/messages";

  @BeforeEach
  void stubUser() {
    when(currentUser.currentUser())
        .thenReturn(new CurrentUser(UUID.randomUUID(), "kc", Role.STUDENT, UUID.randomUUID()));
    when(chat.reply(any(), any(), any())).thenReturn(Flux.just(new ChatChunk.Done(List.of())));
  }

  @Test
  void onlyStudentsMayUseConversationEndpoints() {
    var create = "{\"courseId\":\"" + UUID.randomUUID() + "\"}";
    matrix(() -> post(CONVERSATIONS).contentType(MediaType.APPLICATION_JSON).content(create), 201);
    matrix(() -> get(CONVERSATIONS), 200);
    matrix(() -> get(messages), 200);
    matrix(
        () ->
            post(messages).contentType(MediaType.APPLICATION_JSON).content("{\"text\":\"Hello\"}"),
        200);
    matrix(() -> delete(conversation), 204);
  }

  @Test
  void rejectsInvalidTextBeforeOpeningAnEventStream() throws Exception {
    for (String text : List.of("   ", "a".repeat(2001))) {
      mvc.perform(
              post(messages)
                  .contentType(MediaType.APPLICATION_JSON)
                  .accept(MediaType.TEXT_EVENT_STREAM)
                  .content("{\"text\":\"" + text + "\"}")
                  .with(TestJwt.as(Role.STUDENT)))
          .andExpect(status().isBadRequest())
          .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
          .andExpect(jsonPath("$.fields.text").exists());
    }
  }

  private void matrix(Supplier<MockHttpServletRequestBuilder> request, int studentStatus) {
    new AuthorizationMatrix(mvc, request)
        .expect(studentStatus, Role.STUDENT)
        .expect(403, Role.ADMIN, Role.TEACHER, Role.TUTOR, Role.PARENT)
        .verify(401);
  }
}
