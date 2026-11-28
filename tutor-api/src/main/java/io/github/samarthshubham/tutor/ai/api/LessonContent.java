package io.github.samarthshubham.tutor.ai.api;

import java.util.UUID;

public record LessonContent(
    UUID lessonId, int version, String title, UUID courseId, UUID topicId, String bodyMarkdown) {}
