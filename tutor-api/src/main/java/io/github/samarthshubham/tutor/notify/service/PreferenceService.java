package io.github.samarthshubham.tutor.notify.service;

import io.github.samarthshubham.tutor.common.api.ValidationException;
import io.github.samarthshubham.tutor.notify.domain.NotificationPreferenceRepository;
import io.github.samarthshubham.tutor.notify.domain.NotificationType;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

@Service
public class PreferenceService {
  public record Preferences(boolean emailEnabled, List<NotificationType> mutedTypes) {
    public Preferences {
      mutedTypes = List.copyOf(mutedTypes);
    }
  }

  private static final Preferences DEFAULTS = new Preferences(true, List.of());

  private final NotificationPreferenceRepository repository;
  private final JsonMapper json;
  private final Clock clock;

  PreferenceService(NotificationPreferenceRepository repository, JsonMapper json, Clock clock) {
    this.repository = repository;
    this.json = json;
    this.clock = clock;
  }

  @Transactional(readOnly = true)
  public Preferences get(UUID userId) {
    return repository
        .findById(userId)
        .map(row -> new Preferences(row.isEmailEnabled(), row.getMutedTypes()))
        .orElse(DEFAULTS);
  }

  @Transactional
  public Preferences update(UUID userId, boolean emailEnabled, List<String> mutedTypes) {
    var preferences =
        new Preferences(
            emailEnabled,
            mutedTypes.stream().map(PreferenceService::parseType).distinct().toList());
    repository.upsert(
        userId, emailEnabled, json.writeValueAsString(preferences.mutedTypes()), clock.instant());
    return preferences;
  }

  private static NotificationType parseType(String name) {
    try {
      return NotificationType.valueOf(name);
    } catch (IllegalArgumentException ex) {
      throw new ValidationException(
          "Request is not valid", Map.of("mutedTypes", "contains an unknown notification type"));
    }
  }
}
