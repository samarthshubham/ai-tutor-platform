package io.github.samarthshubham.tutor.practice.service;

import io.github.samarthshubham.tutor.identity.api.RelationshipQuery;
import io.github.samarthshubham.tutor.identity.api.Role;
import io.github.samarthshubham.tutor.identity.api.UserSummary;
import io.github.samarthshubham.tutor.practice.domain.Attempt;
import io.github.samarthshubham.tutor.practice.domain.AttemptStatus;
import io.github.samarthshubham.tutor.practice.domain.Grade;
import io.github.samarthshubham.tutor.practice.domain.PracticeSession;
import io.github.samarthshubham.tutor.practice.domain.QuestionSource;
import io.github.samarthshubham.tutor.practice.domain.QuestionStatus;
import io.github.samarthshubham.tutor.practice.domain.SessionEntry;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

@Component
class SessionViewMapper {
  private final RelationshipQuery users;

  SessionViewMapper(RelationshipQuery users) {
    this.users = users;
  }

  enum Viewer {
    STUDENT,
    PARENT,
    STAFF;

    static Viewer from(Role role) {
      return switch (role) {
        case STUDENT -> STUDENT;
        case PARENT -> PARENT;
        case ADMIN, TEACHER, TUTOR -> STAFF;
      };
    }
  }

  SessionView map(PracticeSession session, List<SessionEntry> entries, Viewer viewer) {
    var names =
        graderNames(
            entries.stream()
                .map(SessionEntry::attempt)
                .map(Attempt::effectiveGrade)
                .filter(Objects::nonNull)
                .toList());
    return new SessionView(
        session.getId(),
        session.getStudentId(),
        session.getCourseId(),
        session.getMode(),
        session.getTitle(),
        session.getStatus(),
        session.getAssignedBy(),
        session.getDueAt(),
        session.getCreatedAt(),
        session.getCompletedAt(),
        session.getAverageScore(),
        entries.stream()
            .filter(entry -> viewer == Viewer.STUDENT || !entry.question().isUnreviewedAdaptive())
            .map(entry -> item(entry, viewer, names))
            .toList());
  }

  private SessionView.ItemView item(SessionEntry entry, Viewer viewer, Map<UUID, String> names) {
    var question = entry.question();
    var attempt = entry.attempt();
    boolean staff = viewer == Viewer.STAFF;
    boolean showCorrectOption = staff || attempt.getStatus() == AttemptStatus.GRADED;
    return new SessionView.ItemView(
        entry.position(),
        new SessionView.QuestionView(
            question.getId(),
            question.getType(),
            question.getDifficulty(),
            question.getStem(),
            question.getOptions(),
            question.getTopicId(),
            question.getSource() == QuestionSource.AI,
            question.isUnreviewedAdaptive() && question.getStatus() == QuestionStatus.DRAFT,
            staff ? question.getReferenceAnswer() : null,
            staff ? question.getRubric() : null,
            showCorrectOption ? question.getCorrectOption() : null),
        attempt(attempt, false, names));
  }

  SessionView.AttemptView attempt(Attempt attempt, boolean includeHistory) {
    var effective = attempt.effectiveGrade();
    var grades =
        includeHistory
            ? attempt.getGrades()
            : effective == null ? List.<Grade>of() : List.of(effective);
    return attempt(attempt, includeHistory, graderNames(grades));
  }

  SessionView.GradeView grade(Grade grade) {
    return grade(grade, graderNames(List.of(grade)));
  }

  private Map<UUID, String> graderNames(List<Grade> grades) {
    var ids = grades.stream().map(Grade::getGraderId).filter(Objects::nonNull).distinct().toList();
    if (ids.isEmpty()) return Map.of();
    return users.findUsers(ids).stream()
        .collect(Collectors.toMap(UserSummary::id, UserSummary::displayName));
  }

  private static SessionView.GradeView grade(Grade grade, Map<UUID, String> names) {
    var id = grade.getGraderId();
    return SessionView.GradeView.from(grade, id == null ? null : names.get(id));
  }

  private static SessionView.AttemptView attempt(
      Attempt attempt, boolean includeHistory, Map<UUID, String> names) {
    var effective = attempt.effectiveGrade();
    return new SessionView.AttemptView(
        attempt.getId(),
        attempt.getStatus(),
        attempt.getDraftText(),
        attempt.getAnswerText(),
        attempt.getSelectedOption(),
        attempt.getDraftSavedAt(),
        attempt.getSubmittedAt(),
        effective == null ? null : grade(effective, names),
        includeHistory ? attempt.getGrades().stream().map(g -> grade(g, names)).toList() : null);
  }
}
