package io.github.samarthshubham.tutor.practice.domain;

import java.util.UUID;

public record SessionEntry(UUID sessionId, int position, Question question, Attempt attempt) {}
