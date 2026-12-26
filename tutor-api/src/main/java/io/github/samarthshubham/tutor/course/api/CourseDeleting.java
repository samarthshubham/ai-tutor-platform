package io.github.samarthshubham.tutor.course.api;

import java.util.UUID;

public record CourseDeleting(UUID courseId) {
  public static final int NOTIFICATIONS = 1;
  public static final int LEARNER_RECORDS = 2;
  public static final int PRACTICE = 3;
  public static final int CONTENT = 4;
}
