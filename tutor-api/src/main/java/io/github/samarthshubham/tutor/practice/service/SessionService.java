package io.github.samarthshubham.tutor.practice.service;

import io.github.samarthshubham.tutor.common.api.ConflictException;
import io.github.samarthshubham.tutor.common.api.NotFoundException;
import io.github.samarthshubham.tutor.common.api.PageResponse;
import io.github.samarthshubham.tutor.common.api.ValidationException;
import io.github.samarthshubham.tutor.course.api.CourseAccess;
import io.github.samarthshubham.tutor.course.api.CourseQuery;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.identity.api.RelationshipQuery;
import io.github.samarthshubham.tutor.practice.api.OpenQuestion;
import io.github.samarthshubham.tutor.practice.api.PracticeAssigned;
import io.github.samarthshubham.tutor.practice.api.PracticeQuery;
import io.github.samarthshubham.tutor.practice.api.TopicGrade;
import io.github.samarthshubham.tutor.practice.domain.Attempt;
import io.github.samarthshubham.tutor.practice.domain.AttemptRepository;
import io.github.samarthshubham.tutor.practice.domain.PracticeMode;
import io.github.samarthshubham.tutor.practice.domain.PracticeSession;
import io.github.samarthshubham.tutor.practice.domain.PracticeSessionRepository;
import io.github.samarthshubham.tutor.practice.domain.QuestionRepository;
import io.github.samarthshubham.tutor.practice.domain.QuestionStatus;
import io.github.samarthshubham.tutor.practice.domain.SessionEntry;
import io.github.samarthshubham.tutor.practice.domain.SessionItem;
import io.github.samarthshubham.tutor.practice.domain.SessionStatus;
import io.github.samarthshubham.tutor.practice.service.SessionViewMapper.Viewer;
import jakarta.persistence.EntityManager;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SessionService implements PracticeQuery {

  private final PracticeSessionRepository sessions;
  private final AttemptRepository attempts;
  private final QuestionRepository questions;
  private final QuestionSelector selector;
  private final CourseAccess access;
  private final CourseQuery courses;
  private final RelationshipQuery relationships;
  private final SessionViewMapper mapper;
  private final EntityManager entities;
  private final ApplicationEventPublisher events;
  private final Clock clock;

  SessionService(
      PracticeSessionRepository sessions,
      AttemptRepository attempts,
      QuestionRepository questions,
      QuestionSelector selector,
      CourseAccess access,
      CourseQuery courses,
      RelationshipQuery relationships,
      SessionViewMapper mapper,
      EntityManager entities,
      ApplicationEventPublisher events,
      Clock clock) {
    this.sessions = sessions;
    this.attempts = attempts;
    this.questions = questions;
    this.selector = selector;
    this.access = access;
    this.courses = courses;
    this.relationships = relationships;
    this.mapper = mapper;
    this.entities = entities;
    this.events = events;
    this.clock = clock;
  }

  @Transactional
  public SessionView start(
      CurrentUser student, UUID courseId, PracticeMode mode, UUID topicId, int count) {
    if (mode != PracticeMode.SELF) {
      throw new ValidationException("Request is not valid", Map.of("mode", "must be SELF"));
    }
    if (topicId == null) {
      throw new ValidationException(
          "Request is not valid", Map.of("topicId", "is required for SELF"));
    }
    access.requireCourseAccess(student, courseId);
    var topic =
        courses
            .findTopic(topicId)
            .filter(found -> found.courseId().equals(courseId))
            .orElseThrow(() -> new NotFoundException("Topic not found"));
    sessions.lockStudentCreation(student.id());
    var selected = selector.select(topicId, student.id(), count);
    var session =
        new PracticeSession(
            student.id(), courseId, mode, selfTitle(topic.name()), null, null, clock.instant());
    return create(session, selected, Viewer.STUDENT);
  }

  @Transactional
  public SessionView assign(
      CurrentUser staff,
      UUID studentId,
      UUID courseId,
      String title,
      List<UUID> questionIds,
      Instant dueAt) {
    access.requireStudentAccess(staff, studentId);
    access.requireCourseAccess(staff, courseId);
    if (!courses.isEnrolled(courseId, studentId)) {
      throw new NotFoundException("Student not found in course");
    }
    if (new HashSet<>(questionIds).size() != questionIds.size()) {
      throw invalidQuestions("must contain distinct questions");
    }
    var requested = questions.findAllById(questionIds);
    if (requested.size() != questionIds.size()
        || requested.stream()
            .anyMatch(q ->
                !q.getCourseId().equals(courseId) || q.getStatus() != QuestionStatus.APPROVED)) {
      throw invalidQuestions("must contain only approved questions from this course");
    }
    var session =
        new PracticeSession(
            studentId, courseId, PracticeMode.ASSIGNED, title, staff.id(), dueAt, clock.instant());
    sessions.lockStudentCreation(studentId);
    var view = create(session, questionIds, Viewer.STAFF);
    events.publishEvent(new PracticeAssigned(session.getId(), studentId, staff.id(), courseId));
    return view;
  }

  @Transactional(readOnly = true)
  public SessionView get(CurrentUser user, UUID sessionId) {
    return map(requireVisible(user, sessionId), Viewer.from(user.role()));
  }

  PracticeSession requireVisible(CurrentUser user, UUID sessionId) {
    var session =
        sessions.findById(sessionId).orElseThrow(() -> new NotFoundException("Session not found"));
    switch (user.role()) {
      case ADMIN, TEACHER -> access.requireCourseAccess(user, session.getCourseId());
      case STUDENT, PARENT, TUTOR -> access.requireStudentAccess(user, session.getStudentId());
    }
    return session;
  }

  @Transactional(readOnly = true)
  public PageResponse<SessionView> list(
      CurrentUser user, UUID studentId, SessionStatus status, int page, int size) {
    if (studentId != null) {
      access.requireStudentAccess(user, studentId);
    }
    var pageable =
        PageRequest.of(page, size, Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")));
    var scope =
        switch (user.role()) {
          case ADMIN, TEACHER -> within("courseId", courses.visibleCourseIds(user));
          case STUDENT -> within("studentId", Set.of(user.id()));
          case PARENT -> within("studentId", relationships.studentIdsOfParent(user.id()));
          case TUTOR -> within("studentId", relationships.studentIdsOfTutor(user.id()));
        };
    var matches =
        Specification.allOf(scope, matching("studentId", studentId), matching("status", status));
    Page<PracticeSession> visible = sessions.findAll(matches, pageable);
    Map<UUID, List<SessionEntry>> entries =
        visible.isEmpty()
            ? Map.of()
            : sessions.entries(visible.stream().map(PracticeSession::getId).toList()).stream()
                .collect(Collectors.groupingBy(SessionEntry::sessionId));
    var viewer = Viewer.from(user.role());
    return PageResponse.from(
        visible.map(session ->
            mapper.map(session, entries.getOrDefault(session.getId(), List.of()), viewer)));
  }

  @Transactional
  public Instant saveDraft(
      CurrentUser student, UUID attemptId, String text, Integer selectedOption) {
    var savedAt = clock.instant().truncatedTo(ChronoUnit.MICROS);
    if (attempts.saveDraft(attemptId, student.id(), text, selectedOption, savedAt) == 1) {
      return savedAt;
    }
    if (!attempts.existsByIdAndStudentId(attemptId, student.id())) {
      throw new NotFoundException("Attempt not found");
    }
    throw new ConflictException("Only a draft attempt can be saved");
  }

  @Override
  @Transactional(readOnly = true)
  public List<TopicGrade> effectiveTopicGrades(UUID studentId, UUID topicId) {
    return attempts.gradedInTopic(studentId, topicId).stream()
        .map(attempt -> {
          var grade = attempt.effectiveGrade();
          return new TopicGrade(
              attempt.getId(),
              grade.getScore(),
              attempt.getGrades().getLast().getCreatedAt(),
              grade.getCreatedAt());
        })
        .sorted(
            Comparator.comparing(TopicGrade::firstGradedAt)
                .thenComparing(grade -> grade.attemptId().toString()))
        .toList();
  }

  @Override
  @Transactional(readOnly = true)
  public List<OpenQuestion> openQuestions(UUID studentId, UUID courseId) {
    return sessions.openQuestions(studentId, courseId).stream()
        .map(question ->
            new OpenQuestion(
                question.getStem(),
                question.getCorrectOption() == null
                    ? question.getReferenceAnswer()
                    : question.getOptions().get(question.getCorrectOption()),
                question.getType()))
        .toList();
  }

  SessionView createAdaptive(UUID studentId, UUID courseId, List<UUID> questionIds) {
    var session =
        new PracticeSession(
            studentId,
            courseId,
            PracticeMode.ADAPTIVE,
            "Adaptive practice",
            null,
            null,
            clock.instant());
    return create(session, questionIds, Viewer.STUDENT);
  }

  private SessionView create(PracticeSession session, List<UUID> questionIds, Viewer viewer) {
    entities.persist(session);
    for (int index = 0; index < questionIds.size(); index++) {
      var questionId = questionIds.get(index);
      entities.persist(new SessionItem(session.getId(), index + 1, questionId));
      entities.persist(
          new Attempt(session.getId(), questionId, session.getStudentId(), session.getCreatedAt()));
    }
    entities.flush();
    return map(session, viewer);
  }

  private SessionView map(PracticeSession session, Viewer viewer) {
    return mapper.map(session, sessions.entries(List.of(session.getId())), viewer);
  }

  private static String selfTitle(String topicName) {
    String prefix = "Practice: ";
    int length = Math.min(topicName.codePointCount(0, topicName.length()), 200 - prefix.length());
    return prefix + topicName.substring(0, topicName.offsetByCodePoints(0, length));
  }

  private static ValidationException invalidQuestions(String reason) {
    return new ValidationException("Request is not valid", Map.of("questionIds", reason));
  }

  private static Specification<PracticeSession> within(String field, Set<UUID> ids) {
    return (root, query, cb) -> ids.isEmpty() ? cb.disjunction() : root.get(field).in(ids);
  }

  private static Specification<PracticeSession> matching(String field, Object value) {
    return value == null
        ? Specification.unrestricted()
        : (root, query, cb) -> cb.equal(root.get(field), value);
  }
}
