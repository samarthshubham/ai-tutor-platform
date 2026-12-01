package io.github.samarthshubham.tutor.mastery.domain;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface TopicMasteryRepository extends JpaRepository<TopicMastery, TopicMasteryId> {

  // The student row exists before the first grade. One lock also orders batches across topics.
  @Query(
      value = "select id from app_user where id = :studentId for no key update",
      nativeQuery = true)
  UUID lockStudent(UUID studentId);

  List<TopicMastery> findByStudentIdAndTopicIdIn(UUID studentId, Collection<UUID> topicIds);

  @Query(
      """
      select m.topicId as topicId, m.mastery as mastery
      from TopicMastery m
      where m.studentId = :studentId and m.topicId in :topicIds and m.mastery < 0.75
      order by m.mastery, m.topicId
      """)
  List<Weak> weakTopics(UUID studentId, Collection<UUID> topicIds, Limit limit);

  @Query(
      """
      select m.topicId as topicId, avg(m.mastery) as averageMastery,
             sum(case when m.mastery < 0.40 then 1 else 0 end) as studentsBelowDeveloping
      from TopicMastery m
      where m.topicId in :topicIds and m.studentId in :studentIds
      group by m.topicId
      """)
  List<TopicAverage> topicAverages(Collection<UUID> topicIds, Collection<UUID> studentIds);

  @Query(
      """
      select m.studentId as studentId, avg(m.mastery) as averageMastery
      from TopicMastery m
      where m.topicId in :topicIds and m.studentId in :studentIds
      group by m.studentId
      """)
  List<StudentAverage> studentAverages(Collection<UUID> topicIds, Collection<UUID> studentIds);

  interface Weak {
    UUID getTopicId();

    BigDecimal getMastery();
  }

  interface TopicAverage {
    UUID getTopicId();

    double getAverageMastery();

    long getStudentsBelowDeveloping();
  }

  interface StudentAverage {
    UUID getStudentId();

    double getAverageMastery();
  }
}
