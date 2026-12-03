package io.github.samarthshubham.tutor.cms.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import io.github.samarthshubham.tutor.ai.api.AiRateLimiter;
import io.github.samarthshubham.tutor.ai.api.ContentChunk;
import io.github.samarthshubham.tutor.ai.api.ContentSearch;
import io.github.samarthshubham.tutor.ai.api.SearchQuery;
import io.github.samarthshubham.tutor.cms.api.LessonQuery;
import io.github.samarthshubham.tutor.cms.api.LessonRef;
import io.github.samarthshubham.tutor.cms.api.LessonStatus;
import io.github.samarthshubham.tutor.common.api.NotFoundException;
import io.github.samarthshubham.tutor.course.api.CourseAccess;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.identity.api.CurrentUserProvider;
import io.github.samarthshubham.tutor.identity.api.Role;
import io.github.samarthshubham.tutor.support.AuthorizationMatrix;
import io.github.samarthshubham.tutor.support.TestJwt;
import io.github.samarthshubham.tutor.support.WebSliceTest;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

@WebSliceTest(ContentSearchController.class)
class ContentSearchControllerTest {

  private static final UUID COURSE = UUID.randomUUID();
  private static final UUID LESSON = UUID.randomUUID();
  private static final UUID TOPIC = UUID.randomUUID();
  private static final CurrentUser USER =
      new CurrentUser(UUID.randomUUID(), "student", Role.STUDENT, UUID.randomUUID());

  @MockitoBean AiRateLimiter rateLimiter;
  @Autowired MockMvc mvc;
  @Autowired CurrentUserProvider currentUserProvider;
  @MockitoBean CourseAccess access;
  @MockitoBean ContentSearch search;
  @MockitoBean LessonQuery lessons;

  @BeforeEach
  void authenticate() {
    when(currentUserProvider.currentUser()).thenReturn(USER);
  }

  @Test
  void permitsAdminTeacherAndStudentRoles() {
    new AuthorizationMatrix(mvc, () -> request(""))
        .expect(200, Role.ADMIN, Role.TEACHER, Role.STUDENT)
        .expect(403, Role.TUTOR, Role.PARENT)
        .verify(401);
  }

  @Test
  void checksCourseThenSearchesWithDefaultsAndSerializesTheChunk() throws Exception {
    var chunk = new ContentChunk(UUID.randomUUID(), LESSON, "Plants", TOPIC, "Leaf cells", 0.83);
    when(search.search(any())).thenReturn(List.of(chunk));
    when(lessons.findLesson(LESSON))
        .thenReturn(
            Optional.of(new LessonRef(LESSON, COURSE, TOPIC, "Plants", LessonStatus.PUBLISHED, 1)));

    mvc.perform(request("").with(TestJwt.as(Role.STUDENT)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$[0].chunkId").value(chunk.chunkId().toString()))
        .andExpect(jsonPath("$[0].lessonId").value(LESSON.toString()))
        .andExpect(jsonPath("$[0].lessonTitle").value("Plants"))
        .andExpect(jsonPath("$[0].topicId").value(TOPIC.toString()))
        .andExpect(jsonPath("$[0].text").value("Leaf cells"))
        .andExpect(jsonPath("$[0].score").value(0.83));
    verify(access).requireCourseAccess(USER, COURSE);
    verify(search).search(new SearchQuery("green leaves", Set.of(COURSE), null, 5));
  }

  @Test
  void hidesArchivedLessonsBeforeTheirIndexRowsAreRemoved() throws Exception {
    when(search.search(any()))
        .thenReturn(
            List.of(
                new ContentChunk(UUID.randomUUID(), LESSON, "Plants", TOPIC, "Leaf cells", 0.83)));
    when(lessons.findLesson(LESSON))
        .thenReturn(
            Optional.of(new LessonRef(LESSON, COURSE, TOPIC, "Plants", LessonStatus.ARCHIVED, 1)));
    mvc.perform(
            request(",\"lessonId\":\"%s\",\"topK\":1".formatted(LESSON))
                .with(TestJwt.as(Role.STUDENT)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.length()").value(0));
    verify(search).search(new SearchQuery("green leaves", Set.of(COURSE), LESSON, 1));
  }

  @Test
  void deniesHiddenCoursesBeforeSearching() throws Exception {
    doThrow(new NotFoundException("Course not found"))
        .when(access)
        .requireCourseAccess(USER, COURSE);
    mvc.perform(request("").with(TestJwt.as(Role.STUDENT))).andExpect(status().isNotFound());
    verifyNoInteractions(search, lessons);
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "{\"query\":\"leaves\"}",
        "{\"courseId\":\"%s\",\"query\":\"   \"}",
        "{\"courseId\":\"%s\",\"query\":\"leaves\",\"topK\":0}",
        "{\"courseId\":\"%s\",\"query\":\"leaves\",\"topK\":11}"
      })
  void rejectsInvalidInputs(String body) throws Exception {
    mvc.perform(
            post("/api/content-search")
                .contentType(MediaType.APPLICATION_JSON)
                .content(body.formatted(COURSE))
                .with(TestJwt.as(Role.STUDENT)))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
    verifyNoInteractions(access, search, lessons);
  }

  private static MockHttpServletRequestBuilder request(String suffix) {
    return post("/api/content-search")
        .contentType(MediaType.APPLICATION_JSON)
        .content("{\"courseId\":\"%s\",\"query\":\"green leaves\"%s}".formatted(COURSE, suffix));
  }
}
