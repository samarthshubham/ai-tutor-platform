package io.github.samarthshubham.tutor.cms.web;

import io.github.samarthshubham.tutor.ai.api.AiRateLimiter;
import io.github.samarthshubham.tutor.ai.api.ContentChunk;
import io.github.samarthshubham.tutor.ai.api.ContentSearch;
import io.github.samarthshubham.tutor.ai.api.SearchQuery;
import io.github.samarthshubham.tutor.cms.api.LessonQuery;
import io.github.samarthshubham.tutor.cms.api.LessonStatus;
import io.github.samarthshubham.tutor.course.api.CourseAccess;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.HashMap;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ContentSearchController {

  private final CourseAccess access;
  private final AiRateLimiter rateLimiter;
  private final ContentSearch search;
  private final LessonQuery lessons;

  public ContentSearchController(
      CourseAccess access, ContentSearch search, LessonQuery lessons, AiRateLimiter rateLimiter) {
    this.rateLimiter = rateLimiter;
    this.access = access;
    this.search = search;
    this.lessons = lessons;
  }

  @PostMapping("/api/content-search")
  @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER', 'STUDENT')")
  @Operation(summary = "Search published lesson passages in a course")
  public List<ContentChunk> search(
      CurrentUser user, @Valid @RequestBody ContentSearchRequest request) {
    access.requireCourseAccess(user, request.courseId());
    rateLimiter.check(user.id());
    var query =
        new SearchQuery(
            request.query(),
            Set.of(request.courseId()),
            request.lessonId(),
            request.topK() == null ? 5 : request.topK());
    // Archive cleanup is asynchronous, so the index can still contain unreadable lessons.
    var readableLessons = new HashMap<UUID, Boolean>();
    return search.search(query).stream()
        .filter(chunk ->
            readableLessons.computeIfAbsent(
                chunk.lessonId(), id -> isPublished(id, request.courseId())))
        .toList();
  }

  private boolean isPublished(UUID id, UUID courseId) {
    return lessons
        .findLesson(id)
        .filter(
            lesson -> lesson.status() != LessonStatus.ARCHIVED && lesson.publishedVersion() != null)
        .filter(lesson -> courseId.equals(lesson.courseId()))
        .isPresent();
  }

  public record ContentSearchRequest(
      @NotNull UUID courseId,
      @NotBlank String query,
      UUID lessonId,
      @Min(1) @Max(10) Integer topK) {}
}
