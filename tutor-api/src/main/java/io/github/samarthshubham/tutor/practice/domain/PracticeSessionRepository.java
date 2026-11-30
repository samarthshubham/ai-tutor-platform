package io.github.samarthshubham.tutor.practice.domain;

import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface PracticeSessionRepository
    extends JpaRepository<PracticeSession, UUID>, JpaSpecificationExecutor<PracticeSession> {

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select s from PracticeSession s where s.id = :id")
  Optional<PracticeSession> lockSession(UUID id);

  // Keep selection and attempt creation ordered for the same student across requests.
  @Query(
      value =
          "select true from pg_advisory_xact_lock(hashtextextended(cast(:studentId as text), 4529))",
      nativeQuery = true)
  boolean lockStudentCreation(UUID studentId);

  @Query(
      """
      select new io.github.samarthshubham.tutor.practice.domain.SessionEntry(i.id.sessionId, i.id.position, q, a)
      from SessionItem i join Question q on q.id = i.questionId
      join Attempt a on a.sessionId = i.id.sessionId and a.questionId = q.id
      where i.id.sessionId in :sessionIds
      order by i.id.position
      """)
  List<SessionEntry> entries(Collection<UUID> sessionIds);

  @Query(
      """
      select distinct q.stem from Attempt a join PracticeSession s on s.id = a.sessionId
      join Question q on q.id = a.questionId
      where a.studentId = :studentId and s.courseId = :courseId
        and s.status = IN_PROGRESS and a.status = DRAFT
      order by q.stem
      """)
  List<String> openQuestionStems(UUID studentId, UUID courseId);
}
