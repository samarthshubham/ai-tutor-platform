package io.github.samarthshubham.tutor.notify.web;

import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.notify.service.PreferenceService;
import io.github.samarthshubham.tutor.notify.service.PreferenceService.Preferences;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/notification-preferences")
@PreAuthorize("hasAnyRole('ADMIN', 'TEACHER', 'TUTOR', 'STUDENT', 'PARENT')")
public class NotificationPreferenceController {
  public record Update(@NotNull Boolean emailEnabled, @NotNull List<@NotBlank String> mutedTypes) {}

  private final PreferenceService preferences;

  public NotificationPreferenceController(PreferenceService preferences) {
    this.preferences = preferences;
  }

  @GetMapping
  @Operation(summary = "Get the caller's notification preferences")
  public Preferences get(CurrentUser user) {
    return preferences.get(user.id());
  }

  @PutMapping
  @Operation(summary = "Update the caller's notification preferences")
  public Preferences update(CurrentUser user, @Valid @RequestBody Update update) {
    return preferences.update(user.id(), update.emailEnabled(), update.mutedTypes());
  }
}
