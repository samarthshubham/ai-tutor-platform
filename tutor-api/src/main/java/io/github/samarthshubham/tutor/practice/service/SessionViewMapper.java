package io.github.samarthshubham.tutor.practice.service;

import io.github.samarthshubham.tutor.identity.api.Role;
import io.github.samarthshubham.tutor.practice.domain.Attempt;
import io.github.samarthshubham.tutor.practice.domain.AttemptStatus;
import io.github.samarthshubham.tutor.practice.domain.PracticeSession;
import io.github.samarthshubham.tutor.practice.domain.QuestionSource;
import io.github.samarthshubham.tutor.practice.domain.SessionEntry;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
class SessionViewMapper {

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
        entries.stream().map(entry -> item(entry, viewer)).toList());
  }

  private SessionView.ItemView item(SessionEntry entry, Viewer viewer) {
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
            staff ? question.getReferenceAnswer() : null,
            staff ? question.getRubric() : null,
            showCorrectOption ? question.getCorrectOption() : null),
        attempt(attempt, false));
  }

  static SessionView.AttemptView attempt(Attempt attempt, boolean includeHistory) {
    var effective = attempt.effectiveGrade();
    return new SessionView.AttemptView(
        attempt.getId(),
        attempt.getStatus(),
        attempt.getDraftText(),
        attempt.getAnswerText(),
        attempt.getSelectedOption(),
        attempt.getDraftSavedAt(),
        attempt.getSubmittedAt(),
        effective == null ? null : SessionView.GradeView.from(effective),
        includeHistory
            ? attempt.getGrades().stream().map(SessionView.GradeView::from).toList()
            : null);
  }
}
