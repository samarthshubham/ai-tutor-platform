package io.github.samarthshubham.tutor.practice.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;

public interface QuestionRepository
    extends JpaRepository<Question, UUID>, JpaSpecificationExecutor<Question> {

  @Query(
      """
      select q.id from Question q
      where q.topicId = :topicId and q.status = APPROVED
        and not exists (select 1 from Attempt a where a.questionId = q.id and a.studentId = :studentId)
      order by q.difficulty, q.id
      """)
  List<UUID> unattempted(UUID topicId, UUID studentId, Pageable limit);

  @Query(
      """
      select q.id from Question q join Attempt a on a.questionId = q.id
      where q.topicId = :topicId and q.status = APPROVED and a.studentId = :studentId
      group by q.id order by max(a.createdAt), q.id
      """)
  List<UUID> oldestAttempted(UUID topicId, UUID studentId, Pageable limit);

  record TopicCount(UUID topicId, long count) {}

  @Query(
      """
      select new io.github.samarthshubham.tutor.practice.domain.QuestionRepository$TopicCount(q.topicId, count(q.id))
      from Question q
      where q.courseId = :courseId and q.status = APPROVED
        and not exists (select 1 from Attempt a where a.questionId = q.id and a.studentId = :studentId)
      group by q.topicId
      """)
  List<TopicCount> unattemptedCounts(UUID courseId, UUID studentId);

  @Query(
      """
      select q.id from Question q
      where q.topicId = :topicId and q.status = APPROVED
        and not exists (select 1 from Attempt a where a.questionId = q.id and a.studentId = :studentId)
      order by abs(q.difficulty - :difficulty), q.difficulty, q.id
      """)
  List<UUID> nearestUnattempted(UUID topicId, UUID studentId, int difficulty, Pageable limit);

  @Query(
      """
      select q.id from Question q
      where q.id in :ids and q.status = APPROVED
        and not exists (select 1 from Attempt a where a.questionId = q.id and a.studentId = :studentId)
      """)
  List<UUID> stillUnattempted(List<UUID> ids, UUID studentId);

  boolean existsByTopicId(UUID topicId);

  List<Question> findByTopicIdAndStatusOrderByCreatedAtAscIdAsc(
      UUID topicId, QuestionStatus status);

  @Query(
      """
      select q.stemEmbedding from Question q
      where q.courseId = :courseId and q.topicId = :topicId
        and q.status <> :excludedStatus and q.stemEmbedding is not null
      """)
  List<String> stemEmbeddings(UUID courseId, UUID topicId, QuestionStatus excludedStatus);
}
