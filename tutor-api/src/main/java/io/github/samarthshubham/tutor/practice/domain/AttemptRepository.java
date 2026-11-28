package io.github.samarthshubham.tutor.practice.domain;

import java.time.Instant;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface AttemptRepository extends JpaRepository<Attempt, UUID> {

  @Modifying
  @Query(
      """
      update Attempt a
      set a.draftText = :text, a.selectedOption = :option, a.draftSavedAt = :savedAt
      where a.id = :id and a.studentId = :studentId and a.status = DRAFT
      """)
  int saveDraft(UUID id, UUID studentId, String text, Integer option, Instant savedAt);

  boolean existsByIdAndStudentId(UUID id, UUID studentId);
}
