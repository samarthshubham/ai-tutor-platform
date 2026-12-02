package io.github.samarthshubham.tutor.mastery.chat;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "chat_conversation")
class ChatConversation {
  @Id private UUID id;

  @Column(nullable = false)
  private UUID studentId;

  @Column(nullable = false)
  private UUID courseId;

  @Column(length = 200)
  private String title;

  @Column(nullable = false)
  private Instant createdAt;

  @Column(nullable = false)
  private Instant updatedAt;

  protected ChatConversation() {}

  ChatConversation(UUID studentId, UUID courseId, Instant now) {
    this.id = UUID.randomUUID();
    this.studentId = studentId;
    this.courseId = courseId;
    this.createdAt = now;
    this.updatedAt = now;
  }

  void startTurn(String text, Instant now) {
    if (title == null) {
      String trimmed = text.strip();
      int length = Math.min(60, trimmed.codePointCount(0, trimmed.length()));
      title = trimmed.substring(0, trimmed.offsetByCodePoints(0, length));
    }
    updatedAt = now;
  }

  UUID courseId() {
    return courseId;
  }

  ConversationView view() {
    return new ConversationView(
        id, courseId, title == null ? "New conversation" : title, createdAt);
  }
}
