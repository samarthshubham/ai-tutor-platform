package io.github.samarthshubham.tutor.ai.api;

import java.time.Instant;

public record RecentAttempt(
    String questionStem, String topicName, double score, Instant gradedAt) {}
