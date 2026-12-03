package io.github.samarthshubham.tutor.notify.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;

import io.github.samarthshubham.tutor.common.api.ValidationException;
import io.github.samarthshubham.tutor.notify.domain.NotificationPreferenceRepository;
import io.github.samarthshubham.tutor.notify.domain.NotificationType;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

class PreferenceServiceTest {
  private final UUID user = UUID.randomUUID();
  private final NotificationPreferenceRepository repository =
      mock(NotificationPreferenceRepository.class);
  private final PreferenceService preferences =
      new PreferenceService(
          repository, JsonMapper.builder().build(), Clock.fixed(Instant.EPOCH, ZoneOffset.UTC));

  @Test
  void defaultsWithoutWritingARecord() {
    assertThat(preferences.get(user)).isEqualTo(new PreferenceService.Preferences(true, List.of()));
    verify(repository).findById(user);
    verifyNoMoreInteractions(repository);
  }

  @Test
  void storesOnlyDistinctKnownTypes() {
    var updated =
        preferences.update(user, false, List.of("PRACTICE_ASSIGNED", "PRACTICE_ASSIGNED"));
    assertThat(updated.mutedTypes()).containsExactly(NotificationType.PRACTICE_ASSIGNED);
    assertThat(updated.emailEnabled()).isFalse();
    verify(repository).upsert(user, false, "[\"PRACTICE_ASSIGNED\"]", Instant.EPOCH);
  }

  @Test
  void rejectsAnUnknownTypeBeforeWriting() {
    assertThatThrownBy(() -> preferences.update(user, false, List.of("COURSE_ARCHIVED")))
        .isInstanceOf(ValidationException.class);
    verifyNoMoreInteractions(repository);
  }
}
