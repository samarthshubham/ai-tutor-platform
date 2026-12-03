package io.github.samarthshubham.tutor.mastery.chat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import io.github.samarthshubham.tutor.ai.api.AiRateLimiter;
import io.github.samarthshubham.tutor.ai.api.ChatChunk;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.identity.api.CurrentUserProvider;
import io.github.samarthshubham.tutor.identity.api.Role;
import io.github.samarthshubham.tutor.support.AuthorizationMatrix;
import io.github.samarthshubham.tutor.support.TestJwt;
import io.github.samarthshubham.tutor.support.WebSliceTest;
import jakarta.servlet.AsyncEvent;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockAsyncContext;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import reactor.core.publisher.Flux;

@WebSliceTest(ChatController.class)
class ChatControllerTest {
  private static final String CONVERSATIONS = "/api/chat/conversations";
  @MockitoBean AiRateLimiter rateLimiter;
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

  @Test
  void returnsJsonAndCancelsWhenTheRequestTimesOutBeforeStreaming() throws Exception {
    var subscribed = new CountDownLatch(1);
    var cancelled = new CountDownLatch(1);
    when(chat.reply(any(), any(), any()))
        .thenReturn(
            Flux.<ChatChunk>never()
                .doOnSubscribe(subscription -> subscribed.countDown())
                .doOnCancel(cancelled::countDown));
    var pending =
        mvc.perform(
                post(messages)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.TEXT_EVENT_STREAM)
                    .content("{\"text\":\"Hello\"}")
                    .with(TestJwt.as(Role.STUDENT)))
            .andExpect(request().asyncStarted())
            .andReturn();
    assertThat(subscribed.await(5, TimeUnit.SECONDS)).isTrue();
    var context = (MockAsyncContext) pending.getRequest().getAsyncContext();
    for (var listener : context.getListeners()) {
      listener.onTimeout(new AsyncEvent(context));
    }
    mvc.perform(asyncDispatch(pending))
        .andExpect(status().isServiceUnavailable())
        .andExpect(jsonPath("$.code").value("AI_UNAVAILABLE"));
    assertThat(cancelled.await(5, TimeUnit.SECONDS)).isTrue();
  }

  private void matrix(Supplier<MockHttpServletRequestBuilder> request, int studentStatus) {
    new AuthorizationMatrix(mvc, request)
        .expect(studentStatus, Role.STUDENT)
        .expect(403, Role.ADMIN, Role.TEACHER, Role.TUTOR, Role.PARENT)
        .verify(401);
  }
}
