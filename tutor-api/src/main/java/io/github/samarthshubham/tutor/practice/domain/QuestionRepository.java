package io.github.samarthshubham.tutor.practice.domain;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;

public interface QuestionRepository
    extends JpaRepository<Question, UUID>, JpaSpecificationExecutor<Question> {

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
