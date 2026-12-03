package io.github.samarthshubham.tutor.notify.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import io.github.samarthshubham.tutor.common.api.NotFoundException;
import io.github.samarthshubham.tutor.common.api.PageResponse;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.identity.api.CurrentUserProvider;
import io.github.samarthshubham.tutor.identity.api.Role;
import io.github.samarthshubham.tutor.notify.service.NotificationInbox;
import io.github.samarthshubham.tutor.notify.service.NotificationView;
import io.github.samarthshubham.tutor.support.AuthorizationMatrix;
import io.github.samarthshubham.tutor.support.TestJwt;
import io.github.samarthshubham.tutor.support.WebSliceTest;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

@WebSliceTest(NotificationController.class)
class NotificationControllerTest {
  private static final String INBOX = "/api/notifications";
  private static final UUID ID = UUID.randomUUID();

  @Autowired MockMvc mvc;
  @Autowired CurrentUserProvider currentUserProvider;
  @MockitoBean NotificationInbox inbox;

  @BeforeEach
  void stub() {
    when(currentUserProvider.currentUser())
        .thenReturn(new CurrentUser(UUID.randomUUID(), "kc", Role.PARENT, UUID.randomUUID()));
    when(inbox.list(any(), isNull(), anyInt(), anyInt()))
        .thenReturn(new PageResponse<>(List.of(), 0, 20, 0, 0));
  }

  @Test
  void allFiveRolesMayUseEachEndpoint() {
    verifyRoles(() -> get(INBOX), 200);
    verifyRoles(() -> get(INBOX + "/unread-count"), 200);
    verifyRoles(() -> post(INBOX + "/" + ID + "/read"), 204);
    verifyRoles(() -> post(INBOX + "/read-all"), 204);
  }

  @Test
  void forwardsTheFilterAndReturnsTheNotificationShape() throws Exception {
    when(inbox.list(any(), eq(true), eq(0), eq(2)))
        .thenReturn(
            new PageResponse<>(
                List.of(
                    new NotificationView(
                        ID,
                        "SESSION_GRADED",
                        "Results",
                        "Practice complete",
                        "/practice/" + ID + "/results",
                        null,
                        Instant.EPOCH)),
                0,
                2,
                1,
                1));
    when(inbox.unreadCount(any())).thenReturn(1L);
    mvc.perform(get(INBOX).param("unread", "true").param("size", "2").with(TestJwt.as(Role.PARENT)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.content[0].id").value(ID.toString()))
        .andExpect(jsonPath("$.content[0].type").value("SESSION_GRADED"))
        .andExpect(jsonPath("$.content[0].readAt").isEmpty())
        .andExpect(jsonPath("$.content[0].createdAt").value(Instant.EPOCH.toString()))
        .andExpect(jsonPath("$.totalElements").value(1));
    mvc.perform(get(INBOX + "/unread-count").with(TestJwt.as(Role.PARENT)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.count").value(1));
  }

  @Test
  void rejectsOversizePagesAndReturnsTheSharedMissingResourceError() throws Exception {
    mvc.perform(get(INBOX).param("size", "101").with(TestJwt.as(Role.PARENT)))
        .andExpect(status().isBadRequest());
    doThrow(new NotFoundException("Notification not found")).when(inbox).markRead(any(), eq(ID));
    mvc.perform(post(INBOX + "/" + ID + "/read").with(TestJwt.as(Role.PARENT)))
        .andExpect(status().isNotFound())
        .andExpect(jsonPath("$.code").value("NOT_FOUND"));
  }

  private void verifyRoles(Supplier<MockHttpServletRequestBuilder> request, int status) {
    new AuthorizationMatrix(mvc, request)
        .expect(status, Role.ADMIN, Role.TEACHER, Role.TUTOR, Role.STUDENT, Role.PARENT)
        .verify(401);
  }
}
