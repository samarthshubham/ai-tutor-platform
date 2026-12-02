package io.github.samarthshubham.tutor.mastery.chat;

import java.time.Instant;
import java.util.UUID;

public record ConversationView(UUID id, UUID courseId, String title, Instant createdAt) {}
