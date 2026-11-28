package io.github.samarthshubham.tutor.cms.service;

import java.util.UUID;

record LessonReindexRequested(UUID lessonId, int version) {}
