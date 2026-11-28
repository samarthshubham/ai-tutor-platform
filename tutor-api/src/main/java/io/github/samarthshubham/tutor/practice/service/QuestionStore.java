package io.github.samarthshubham.tutor.practice.service;

import io.github.samarthshubham.tutor.ai.api.GeneratedQuestion;
import io.github.samarthshubham.tutor.common.api.ConflictException;
import io.github.samarthshubham.tutor.common.api.NotFoundException;
import io.github.samarthshubham.tutor.common.api.ValidationException;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.practice.domain.Question;
import io.github.samarthshubham.tutor.practice.domain.QuestionRepository;
import io.github.samarthshubham.tutor.practice.domain.QuestionStatus;
import java.time.Clock;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
class QuestionStore {

  record EditSnapshot(String stem, long version) {}

  private final QuestionRepository questions;
  private final QuestionBankScope scope;
  private final Clock clock;

  QuestionStore(QuestionRepository questions, QuestionBankScope scope, Clock clock) {
    this.questions = questions;
    this.scope = scope;
    this.clock = clock;
  }

  @Transactional(readOnly = true)
  public void checkCreation(CurrentUser user, UUID courseId, UUID topicId, UUID lessonId) {
    requireCreationScope(user, courseId, topicId, lessonId);
  }

  public QuestionView create(
      CurrentUser user, QuestionContent input, GeneratedQuestion content, float[] embedding) {
    requireCreationScope(user, input.courseId(), input.topicId(), input.lessonId());
    return QuestionView.from(
        questions.saveAndFlush(
            Question.manual(
                input.courseId(),
                input.topicId(),
                input.lessonId(),
                user.id(),
                input.difficulty(),
                content,
                embedding,
                clock.instant())));
  }

  @Transactional(readOnly = true)
  public EditSnapshot editable(CurrentUser user, UUID id, QuestionContent input) {
    Question question = writable(user, id);
    question.getStatus().requireEditable();
    checkScopeUnchanged(question, input);
    return new EditSnapshot(question.getStem(), question.getVersion());
  }

  public QuestionView edit(
      CurrentUser user,
      UUID id,
      EditSnapshot snapshot,
      int difficulty,
      GeneratedQuestion content,
      float[] embedding) {
    Question question = writable(user, id);
    if (question.getVersion() != snapshot.version()) {
      throw new ConflictException("The question changed. Reload it before editing.");
    }
    question.edit(content, difficulty, embedding, clock.instant());
    questions.flush();
    return QuestionView.from(question);
  }

  public QuestionView review(CurrentUser user, UUID id, QuestionStatus next, String reason) {
    Question question = writable(user, id);
    question.review(next, user.id(), reason, clock.instant());
    questions.flush();
    return QuestionView.from(question);
  }

  private Question writable(CurrentUser user, UUID id) {
    Question question =
        questions.findById(id).orElseThrow(() -> new NotFoundException("Question not found"));
    scope.requireWritable(user, question.getCourseId());
    return question;
  }

  private void requireCreationScope(CurrentUser user, UUID courseId, UUID topicId, UUID lessonId) {
    scope.requireWritable(user, courseId);
    scope.requireTopic(courseId, topicId);
    scope.requireLessonInCourse(courseId, lessonId);
  }

  private static void checkScopeUnchanged(Question question, QuestionContent input) {
    if ((input.courseId() != null && !input.courseId().equals(question.getCourseId()))
        || (input.topicId() != null && !input.topicId().equals(question.getTopicId()))
        || (input.lessonId() != null && !input.lessonId().equals(question.getLessonId()))) {
      throw new ValidationException(
          "Request is not valid",
          Map.of("question", "Course, topic and source lesson cannot change"));
    }
  }
}
