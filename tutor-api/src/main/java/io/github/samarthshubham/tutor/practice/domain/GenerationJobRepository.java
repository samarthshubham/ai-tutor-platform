package io.github.samarthshubham.tutor.practice.domain;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface GenerationJobRepository extends JpaRepository<GenerationJob, UUID> {

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select j from GenerationJob j where j.id = :id")
  Optional<GenerationJob> lockById(UUID id);

  List<GenerationJob> findByCourseIdIn(Collection<UUID> courseIds, Pageable page);

  List<GenerationJob> findByStatusAndStartedAtBefore(GenerationStatus status, Instant cutoff);

  List<GenerationJob> findByStatus(GenerationStatus status);

  boolean existsByTopicId(UUID topicId);
}
