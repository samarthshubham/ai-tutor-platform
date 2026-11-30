package io.github.samarthshubham.tutor.mastery.domain;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface TopicMasteryRepository extends JpaRepository<TopicMastery, TopicMasteryId> {

  // The student row exists before the first grade. One lock also orders batches across topics.
  @Query(
      value = "select id from app_user where id = :studentId for no key update",
      nativeQuery = true)
  UUID lockStudent(UUID studentId);

  List<TopicMastery> findByStudentIdAndTopicIdIn(UUID studentId, Collection<UUID> topicIds);
}
