package io.github.samarthshubham.tutor.mastery.chat;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

interface ChatConversationRepository extends JpaRepository<ChatConversation, UUID> {
  List<ChatConversation> findByStudentIdOrderByUpdatedAtDescIdDesc(UUID studentId);

  Optional<ChatConversation> findByIdAndStudentId(UUID id, UUID studentId);
}
