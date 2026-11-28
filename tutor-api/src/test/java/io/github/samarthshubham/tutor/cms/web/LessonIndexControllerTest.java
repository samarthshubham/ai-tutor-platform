package io.github.samarthshubham.tutor.cms.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import io.github.samarthshubham.tutor.cms.service.LessonIndexService;
import io.github.samarthshubham.tutor.cms.service.LessonIndexView;
import io.github.samarthshubham.tutor.common.api.ConflictException;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.identity.api.CurrentUserProvider;
import io.github.samarthshubham.tutor.identity.api.Role;
import io.github.samarthshubham.tutor.support.AuthorizationMatrix;
import io.github.samarthshubham.tutor.support.TestJwt;
import io.github.samarthshubham.tutor.support.WebSliceTest;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebSliceTest(LessonIndexController.class)
class LessonIndexControllerTest {

  private static final UUID ID = UUID.randomUUID();
  private static final String PATH = "/api/lessons/" + ID;
  private static final CurrentUser ADMIN = new CurrentUser(ID, "admin", Role.ADMIN, ID);

  @Autowired MockMvc mvc;
  @Autowired CurrentUserProvider currentUserProvider;
  @MockitoBean LessonIndexService indexes;

  @BeforeEach
  void authenticate() {
    when(currentUserProvider.currentUser()).thenReturn(ADMIN);
  }

  @Test
  void onlyStaffCanReadIndexStatusAndRetry() {
    new AuthorizationMatrix(mvc, () -> get(PATH + "/index-status"))
        .expect(200, Role.ADMIN, Role.TEACHER)
        .expect(403, Role.TUTOR, Role.STUDENT, Role.PARENT)
        .verify(401);
    new AuthorizationMatrix(mvc, () -> post(PATH + "/reindex"))
        .expect(202, Role.ADMIN, Role.TEACHER)
        .expect(403, Role.TUTOR, Role.STUDENT, Role.PARENT)
        .verify(401);
  }

  @Test
  void writesTheDocumentedIndexStatus() throws Exception {
    when(indexes.status(ADMIN, ID))
        .thenReturn(
            new LessonIndexView(
                ID,
                2,
                LessonIndexView.Status.INDEXED,
                5,
                Instant.parse("2026-01-01T00:00:00Z"),
                null));
    mvc.perform(get(PATH + "/index-status").with(TestJwt.as(Role.ADMIN)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.lessonId").value(ID.toString()))
        .andExpect(jsonPath("$.version").value(2))
        .andExpect(jsonPath("$.status").value("INDEXED"))
        .andExpect(jsonPath("$.chunkCount").value(5))
        .andExpect(jsonPath("$.indexedAt").value("2026-01-01T00:00:00Z"))
        .andExpect(jsonPath("$.error").hasJsonPath());
  }

  @Test
  void reindexConflictsWhenNoVersionIsPublished() throws Exception {
    doThrow(new ConflictException("The lesson has no published version to index"))
        .when(indexes)
        .reindex(any(), eq(ID));
    mvc.perform(post(PATH + "/reindex").with(TestJwt.as(Role.TEACHER)))
        .andExpect(status().isConflict());
  }
}
