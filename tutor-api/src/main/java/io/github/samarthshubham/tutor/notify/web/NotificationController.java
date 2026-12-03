package io.github.samarthshubham.tutor.notify.web;

import io.github.samarthshubham.tutor.common.api.PageResponse;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.notify.service.NotificationInbox;
import io.github.samarthshubham.tutor.notify.service.NotificationView;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/notifications")
@PreAuthorize("hasAnyRole('ADMIN', 'TEACHER', 'TUTOR', 'STUDENT', 'PARENT')")
public class NotificationController {
  public record UnreadCount(long count) {}

  private final NotificationInbox inbox;

  public NotificationController(NotificationInbox inbox) {
    this.inbox = inbox;
  }

  @GetMapping
  @Operation(summary = "Page of the caller's notifications, newest first")
  public PageResponse<NotificationView> list(
      CurrentUser user,
      @RequestParam(required = false) Boolean unread,
      @RequestParam(defaultValue = "0") @Min(0) int page,
      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
    return inbox.list(user, unread, page, size);
  }

  @GetMapping("/unread-count")
  @Operation(summary = "Count the caller's unread notifications")
  public UnreadCount unreadCount(CurrentUser user) {
    return new UnreadCount(inbox.unreadCount(user));
  }

  @PostMapping("/{id}/read")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Operation(summary = "Mark one of the caller's notifications read")
  public void markRead(CurrentUser user, @PathVariable UUID id) {
    inbox.markRead(user, id);
  }

  @PostMapping("/read-all")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  @Operation(summary = "Mark all the caller's notifications read")
  public void markAllRead(CurrentUser user) {
    inbox.markAllRead(user);
  }
}
