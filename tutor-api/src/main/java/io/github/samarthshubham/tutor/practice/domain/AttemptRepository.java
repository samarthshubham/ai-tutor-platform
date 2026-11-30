package io.github.samarthshubham.tutor.practice.domain;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface AttemptRepository extends JpaRepository<Attempt, UUID> {

  @Modifying
  @Query(
      """
      update Attempt a
      set a.draftText = :text, a.selectedOption = :option, a.draftSavedAt = :savedAt, a.version = a.version + 1
      where a.id = :id and a.studentId = :studentId and a.status = DRAFT
      """)
  int saveDraft(UUID id, UUID studentId, String text, Integer option, Instant savedAt);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select a from Attempt a where a.sessionId = :sessionId order by a.id")
  List<Attempt> lockAttempts(UUID sessionId);

  @Query("select a.sessionId from Attempt a where a.id = :id and a.studentId = :student")
  Optional<UUID> sessionOfOwner(UUID id, UUID student);

  @Query("select a.sessionId from Attempt a where a.id = :id")
  Optional<UUID> sessionOf(UUID id);

  @Modifying
  @Query(
      "update Attempt a set a.status = GRADING_FAILED, a.version = a.version + 1 where a.status = GRADING and a.submittedAt < :cutoff")
  int failStale(Instant cutoff);

  @Modifying
  @Query(
      "update Attempt a set a.status = GRADING_FAILED, a.version = a.version + 1 where a.status = GRADING and a.id = :id")
  int failGrading(UUID id);

  @Query(
      """
      select a from Attempt a join Question q on q.id = a.questionId join fetch a.grades
      where a.studentId = :studentId and q.topicId = :topicId and a.status = GRADED
      """)
  List<Attempt> gradedInTopic(UUID studentId, UUID topicId);

  boolean existsByIdAndStudentId(UUID id, UUID studentId);
}
