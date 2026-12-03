package io.github.samarthshubham.tutor.notify.service;

import io.github.samarthshubham.tutor.common.api.NotFoundException;
import io.github.samarthshubham.tutor.common.api.PageResponse;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.notify.domain.NotificationRepository;
import java.time.Clock;
import java.util.UUID;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class NotificationInbox {
  private final NotificationRepository notifications;
  private final Clock clock;

  NotificationInbox(NotificationRepository notifications, Clock clock) {
    this.notifications = notifications;
    this.clock = clock;
  }

  @Transactional(readOnly = true)
  public PageResponse<NotificationView> list(CurrentUser user, Boolean unread, int page, int size) {
    return PageResponse.from(
        notifications
            .inbox(
                user.id(),
                unread,
                PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt", "id")))
            .map(NotificationView::from));
  }

  @Transactional(readOnly = true)
  public long unreadCount(CurrentUser user) {
    return notifications.countByUserIdAndReadAtIsNull(user.id());
  }

  @Transactional
  public void markRead(CurrentUser user, UUID id) {
    if (notifications.markRead(id, user.id(), clock.instant()) == 0) {
      throw new NotFoundException("Notification not found");
    }
  }

  @Transactional
  public void markAllRead(CurrentUser user) {
    notifications.markAllRead(user.id(), clock.instant());
  }
}
