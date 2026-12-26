package io.github.samarthshubham.tutor.cms.domain;

import io.github.samarthshubham.tutor.cms.api.LessonStatus;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface LessonRepository extends JpaRepository<Lesson, UUID> {

  boolean existsByTopicId(UUID topicId);

  @Query("select l.id from Lesson l where l.courseId = :courseId")
  List<UUID> idsByCourse(UUID courseId);

  Page<Lesson> findByCourseId(UUID courseId, Pageable pageable);

  Page<Lesson> findByCourseIdAndStatus(UUID courseId, LessonStatus status, Pageable pageable);

  Page<Lesson> findByCourseIdInAndStatus(
      Set<UUID> courseIds, LessonStatus status, Pageable pageable);
}
