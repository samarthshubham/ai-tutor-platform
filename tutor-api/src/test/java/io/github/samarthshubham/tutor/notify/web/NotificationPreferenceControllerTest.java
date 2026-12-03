package io.github.samarthshubham.tutor.notify.web;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.identity.api.CurrentUserProvider;
import io.github.samarthshubham.tutor.identity.api.Role;
import io.github.samarthshubham.tutor.notify.domain.NotificationType;
import io.github.samarthshubham.tutor.notify.service.PreferenceService;
import io.github.samarthshubham.tutor.notify.service.PreferenceService.Preferences;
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

@WebSliceTest(NotificationPreferenceController.class)
class NotificationPreferenceControllerTest {
  private static final String PATH = "/api/notification-preferences";
  private static final UUID ID = UUID.randomUUID();
  private static final String UPDATE =
      """
      {"emailEnabled":false,"mutedTypes":["PRACTICE_ASSIGNED"]}
      """;

  @Autowired MockMvc mvc;
  @Autowired CurrentUserProvider currentUserProvider;
  @MockitoBean PreferenceService preferences;

  @BeforeEach
  void stub() {
    when(currentUserProvider.currentUser())
        .thenReturn(new CurrentUser(ID, "kc", Role.STUDENT, UUID.randomUUID()));
    when(preferences.get(ID)).thenReturn(new Preferences(true, List.of()));
    when(preferences.update(ID, false, List.of("PRACTICE_ASSIGNED")))
        .thenReturn(new Preferences(false, List.of(NotificationType.PRACTICE_ASSIGNED)));
  }

  @Test
  void allFiveRolesCanReadOrUpdateTheirPreferences() {
    verifyRoles(() -> get(PATH));
    verifyRoles(() -> update(UPDATE));
  }

  @Test
  void returnsTheUpdatedShape() throws Exception {
    mvc.perform(update(UPDATE).with(TestJwt.as(Role.STUDENT)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.emailEnabled").value(false))
        .andExpect(jsonPath("$.mutedTypes[0]").value("PRACTICE_ASSIGNED"));
  }

  @Test
  void rejectsMissingPreferenceValues() throws Exception {
    mvc.perform(update("{}").with(TestJwt.as(Role.STUDENT))).andExpect(status().isBadRequest());
    mvc.perform(
            update("{\"emailEnabled\":true,\"mutedTypes\":[null]}").with(TestJwt.as(Role.STUDENT)))
        .andExpect(status().isBadRequest());
  }

  private static MockHttpServletRequestBuilder update(String body) {
    return put(PATH).contentType(MediaType.APPLICATION_JSON).content(body);
  }

  private void verifyRoles(Supplier<MockHttpServletRequestBuilder> request) {
    new AuthorizationMatrix(mvc, request)
        .expect(200, Role.ADMIN, Role.TEACHER, Role.TUTOR, Role.STUDENT, Role.PARENT)
        .verify(401);
  }
}
