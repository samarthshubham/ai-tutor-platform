package io.github.samarthshubham.tutor.mastery.service;

import io.github.samarthshubham.tutor.common.api.NotFoundException;
import io.github.samarthshubham.tutor.course.api.CourseAccess;
import io.github.samarthshubham.tutor.course.api.CourseQuery;
import io.github.samarthshubham.tutor.course.api.TopicRef;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.mastery.api.MasteryQuery;
import io.github.samarthshubham.tutor.mastery.domain.TopicMastery;
import io.github.samarthshubham.tutor.mastery.domain.TopicMasteryRepository;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class MasteryService implements MasteryQuery {
  private final TopicMasteryRepository mastery;
  private final CourseAccess access;
  private final CourseQuery courses;

  MasteryService(TopicMasteryRepository mastery, CourseAccess access, CourseQuery courses) {
    this.mastery = mastery;
    this.access = access;
    this.courses = courses;
  }

  public List<MasteryResponse> get(CurrentUser user, UUID studentId, UUID courseId) {
    access.requireCourseAccess(user, courseId);
    access.requireStudentAccess(user, studentId);
    if (!courses.isEnrolled(courseId, studentId)) throw new NotFoundException("Student not found");

    var topics = courses.topicsOf(courseId);
    var rows =
        rowsFor(studentId, topics).stream()
            .collect(Collectors.toMap(TopicMastery::getTopicId, Function.identity()));
    return topics.stream()
        .filter(topic -> rows.containsKey(topic.id()))
        .map(topic -> response(topic, rows.get(topic.id())))
        .toList();
  }

  @Override
  public Map<UUID, Double> masteryByTopic(UUID studentId, UUID courseId) {
    return rowsFor(studentId, courses.topicsOf(courseId)).stream()
        .collect(Collectors.toUnmodifiableMap(TopicMastery::getTopicId, TopicMastery::getMastery));
  }

  private List<TopicMastery> rowsFor(UUID studentId, List<TopicRef> topics) {
    if (topics.isEmpty()) return List.of();
    return mastery.findByStudentIdAndTopicIdIn(
        studentId, topics.stream().map(TopicRef::id).toList());
  }

  private static MasteryResponse response(TopicRef topic, TopicMastery row) {
    return new MasteryResponse(
        topic.id(),
        topic.name(),
        row.getMastery(),
        MasteryResponse.Band.forMastery(row.getMastery()),
        row.getAttempts(),
        row.getUpdatedAt());
  }
}
