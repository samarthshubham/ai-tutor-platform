package io.github.samarthshubham.tutor.cms.web;

import io.github.samarthshubham.tutor.cms.service.LessonIndexService;
import io.github.samarthshubham.tutor.cms.service.LessonIndexView;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/lessons/{id}")
@PreAuthorize("hasAnyRole('ADMIN', 'TEACHER')")
public class LessonIndexController {

  private final LessonIndexService indexes;

  public LessonIndexController(LessonIndexService indexes) {
    this.indexes = indexes;
  }

  @GetMapping("/index-status")
  @Operation(summary = "Read the current lesson index state")
  public LessonIndexView status(CurrentUser user, @PathVariable UUID id) {
    return indexes.status(user, id);
  }

  @PostMapping("/reindex")
  @ResponseStatus(HttpStatus.ACCEPTED)
  @Operation(summary = "Rebuild the index of the published lesson version")
  public void reindex(CurrentUser user, @PathVariable UUID id) {
    indexes.reindex(user, id);
  }
}
