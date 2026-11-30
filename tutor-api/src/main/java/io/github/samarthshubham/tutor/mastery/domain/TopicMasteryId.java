package io.github.samarthshubham.tutor.mastery.domain;

import java.io.Serializable;
import java.util.UUID;

public record TopicMasteryId(UUID studentId, UUID topicId) implements Serializable {}
