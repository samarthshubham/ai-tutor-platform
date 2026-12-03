package io.github.samarthshubham.tutor.mastery.chat;

import io.github.samarthshubham.tutor.ai.api.ChatChunk;
import io.github.samarthshubham.tutor.ai.api.ChatMessage;
import io.github.samarthshubham.tutor.ai.api.ChatTurn;
import io.github.samarthshubham.tutor.ai.api.TutorChat;
import io.github.samarthshubham.tutor.common.api.ConflictException;
import io.github.samarthshubham.tutor.common.api.NotFoundException;
import io.github.samarthshubham.tutor.course.api.CourseAccess;
import io.github.samarthshubham.tutor.course.api.CourseQuery;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.practice.api.PracticeQuery;
import java.time.Clock;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import reactor.core.publisher.Flux;

@Service
class ChatService {
  private final ChatConversationRepository conversations;
  private final CourseAccess access;
  private final CourseQuery courses;
  private final PracticeQuery practice;
  private final TutorChat chat;
  private final Clock clock;
  private final TransactionTemplate transaction;
  private final Set<UUID> busy = ConcurrentHashMap.newKeySet();

  ChatService(
      ChatConversationRepository conversations,
      CourseAccess access,
      CourseQuery courses,
      PracticeQuery practice,
      TutorChat chat,
      Clock clock,
      PlatformTransactionManager transactions) {
    this.conversations = conversations;
    this.access = access;
    this.courses = courses;
    this.practice = practice;
    this.chat = chat;
    this.clock = clock;
    this.transaction = new TransactionTemplate(transactions);
  }

  @Transactional
  public ConversationView create(CurrentUser user, UUID courseId) {
    access.requireCourseAccess(user, courseId);
    return conversations.save(new ChatConversation(user.id(), courseId, clock.instant())).view();
  }

  @Transactional(readOnly = true)
  public List<ConversationView> list(CurrentUser user) {
    return conversations.findByStudentIdOrderByUpdatedAtDescIdDesc(user.id()).stream()
        .map(ChatConversation::view)
        .toList();
  }

  @Transactional(readOnly = true)
  public List<ChatMessage> history(CurrentUser user, UUID id) {
    owned(user, id);
    return chat.history(id);
  }

  public void delete(CurrentUser user, UUID id) {
    owned(user, id);
    reserve(id);
    try {
      transaction.executeWithoutResult(status -> conversations.delete(owned(user, id)));
    } finally {
      busy.remove(id);
    }
  }

  public Flux<ChatChunk> reply(CurrentUser user, UUID id, String text) {
    var courseId = owned(user, id).courseId();
    access.requireCourseAccess(user, courseId);
    return Flux.using(
        () -> reserve(id),
        ignored -> {
          ChatTurn turn =
              transaction.execute(status -> {
                var conversation = owned(user, id);
                access.requireCourseAccess(user, courseId);
                var course =
                    courses
                        .findCourse(courseId)
                        .orElseThrow(() -> new NotFoundException("Course not found"));
                var questions =
                    practice.openQuestions(user.id(), courseId).stream()
                        .map(question ->
                            new ChatTurn.ProtectedQuestion(
                                question.stem(), question.referenceAnswer(), question.type()))
                        .toList();
                conversation.startTurn(text, clock.instant());
                return new ChatTurn(id, user.id(), courseId, text, questions, course.title());
              });
          return chat.reply(turn);
        },
        busy::remove);
  }

  private ChatConversation owned(CurrentUser user, UUID id) {
    return conversations
        .findByIdAndStudentId(id, user.id())
        .orElseThrow(() -> new NotFoundException("Conversation not found"));
  }

  private UUID reserve(UUID id) {
    if (!busy.add(id)) {
      throw new ConflictException("A reply is already in progress");
    }
    return id;
  }
}
