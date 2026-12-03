package io.github.samarthshubham.tutor.identity.api;

import io.github.samarthshubham.tutor.common.api.CurrentUserId;
import java.util.UUID;

public interface CurrentUserProvider extends CurrentUserId {

  @Override
  default UUID currentUserId() {
    return currentUser().id();
  }

  CurrentUser currentUser();
}
