package io.github.samarthshubham.tutor.practice.service;

import io.github.samarthshubham.tutor.common.api.ConflictException;
import io.github.samarthshubham.tutor.common.api.NotFoundException;
import io.github.samarthshubham.tutor.course.api.CourseAccess;
import io.github.samarthshubham.tutor.course.api.CourseDeleting;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.practice.api.PracticeRecordQuery;
import io.github.samarthshubham.tutor.practice.api.SessionDeleted;
import io.github.samarthshubham.tutor.practice.domain.PracticeSessionRepository;
import jakarta.persistence.EntityManager;
import java.util.List;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PracticeDeletion implements PracticeRecordQuery {

  private static final String SESSIONS_OF_COURSE =
      "select id from practice_session where course_id = ?";
  private static final String ONE_SESSION = "select cast(? as uuid)";

  private final PracticeSessionRepository sessions;
  private final CourseAccess access;
  private final ApplicationEventPublisher events;
  private final EntityManager entities;
  private final JdbcTemplate jdbc;

  PracticeDeletion(
      PracticeSessionRepository sessions,
      CourseAccess access,
      ApplicationEventPublisher events,
      EntityManager entities,
      JdbcTemplate jdbc) {
    this.sessions = sessions;
    this.access = access;
    this.events = events;
    this.entities = entities;
    this.jdbc = jdbc;
  }

  @Transactional
  public void deleteSession(CurrentUser user, UUID sessionId) {
    var session =
        sessions
            .lockSession(sessionId)
            .orElseThrow(() -> new NotFoundException("Session not found"));
    access.requireCourseAccess(user, session.getCourseId());
    if (exists("select 1 from attempt where session_id = ? and status = 'GRADING'", sessionId)) {
      throw new ConflictException("An answer in this session is still being graded");
    }
    List<UUID> attemptIds =
        jdbc.queryForList("select id from attempt where session_id = ?", UUID.class, sessionId);
    List<UUID> topicIds =
        jdbc.queryForList(
            """
            select distinct q.topic_id from session_item i join question q on q.id = i.question_id
            where i.session_id = ?
            """,
            UUID.class,
            sessionId);
    entities.flush();
    deleteSessions(ONE_SESSION, sessionId);
    entities.clear();
    events.publishEvent(
        new SessionDeleted(sessionId, session.getStudentId(), attemptIds, topicIds));
  }

  @EventListener
  @Order(CourseDeleting.PRACTICE)
  public void deleting(CourseDeleting event) {
    UUID courseId = event.courseId();
    if (exists(
        """
        select 1 from attempt a join practice_session s on s.id = a.session_id
        where s.course_id = ? and a.status = 'GRADING'
        """,
        courseId)) {
      throw new ConflictException("An answer in this course is still being graded");
    }
    if (exists(
        "select 1 from generation_job where course_id = ? and status in ('PENDING', 'RUNNING')",
        courseId)) {
      throw new ConflictException("Questions for this course are still being generated");
    }
    deleteSessions(SESSIONS_OF_COURSE, courseId);
    jdbc.update("delete from question where course_id = ?", courseId);
    jdbc.update("delete from generation_job where course_id = ?", courseId);
  }

  @Override
  public List<UUID> sessionAttemptAndJobIdsOf(UUID courseId) {
    return jdbc.queryForList(
        """
        select id from practice_session where course_id = ?
        union all
        select a.id from attempt a join practice_session s on s.id = a.session_id
        where s.course_id = ?
        union all
        select id from generation_job where course_id = ?
        """,
        UUID.class,
        courseId,
        courseId,
        courseId);
  }

  private void deleteSessions(String sessionIds, UUID id) {
    jdbc.update(
        "delete from grade where attempt_id in (select id from attempt where session_id in ("
            + sessionIds
            + "))",
        id);
    jdbc.update("delete from attempt where session_id in (" + sessionIds + ")", id);
    jdbc.update("delete from session_item where session_id in (" + sessionIds + ")", id);
    jdbc.update("delete from practice_session where id in (" + sessionIds + ")", id);
  }

  private boolean exists(String query, UUID id) {
    return Boolean.TRUE.equals(
        jdbc.queryForObject("select exists (" + query + ")", Boolean.class, id));
  }
}
