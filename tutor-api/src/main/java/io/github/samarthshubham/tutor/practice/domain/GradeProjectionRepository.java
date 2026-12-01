package io.github.samarthshubham.tutor.practice.domain;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

public interface GradeProjectionRepository extends Repository<Grade, UUID> {

  String EFFECTIVE_GRADES =
      """
      select distinct on (a.id)
             a.id as attempt_id, a.student_id, a.question_id, g.score,
             min(g.created_at) over (partition by a.id) as graded_at
      from practice_session s
      join attempt a on a.session_id = s.id
      join grade g on g.attempt_id = a.id
      where s.course_id = :courseId and a.status = 'GRADED'
      """;

  String STUDENT_GRADES =
      EFFECTIVE_GRADES
          + """
          and s.student_id = :studentId
          order by a.id, (g.source = 'HUMAN') desc, g.created_at desc, g.id desc
          """;

  @Query(
      value =
          "with effective_grades as ("
              + STUDENT_GRADES
              + """
              )
              select (select count(*) from practice_session
                      where student_id = :studentId and course_id = :courseId and status = 'GRADED')
                        as "sessionsCompleted",
                     count(*) as "attemptsGraded", coalesce(round(avg(score), 2), 0) as "averageScore"
              from effective_grades
              """,
      nativeQuery = true)
  Totals totals(UUID studentId, UUID courseId);

  @Query(
      value =
          "with effective_grades as ("
              + STUDENT_GRADES
              + """
              )
              select cast(graded_at at time zone 'UTC' as date) as date,
                     round(avg(score), 2) as "averageScore", count(*) as attempts
              from effective_grades
              where graded_at >= :start and graded_at < :end
              group by 1
              order by 1
              """,
      nativeQuery = true)
  List<Day> dailyScores(UUID studentId, UUID courseId, Instant start, Instant end);

  @Query(
      value =
          "with effective_grades as ("
              + STUDENT_GRADES
              + """
                  )
                  select g.attempt_id as "attemptId", q.stem as "questionStem",
                         q.topic_id as "topicId", g.score, g.graded_at as "gradedAt"
                  from effective_grades g join question q on q.id = g.question_id
              where not (q.source = 'AI' and q.generation_job_id is null
                         and q.status in ('DRAFT', 'REJECTED'))
                  order by g.graded_at desc, g.attempt_id desc
                  limit :maxResults
              """,
      nativeQuery = true)
  List<Recent> recentAttempts(UUID studentId, UUID courseId, int maxResults);

  @Query(
      value =
          "with effective_grades as ("
              + EFFECTIVE_GRADES
              + """
              and s.student_id in (:studentIds)
              order by a.id, (g.source = 'HUMAN') desc, g.created_at desc, g.id desc
              )
              select student_id as "studentId", count(*) as "attemptsGraded",
                     max(graded_at) as "lastActiveAt"
              from effective_grades
              group by student_id
              """,
      nativeQuery = true)
  List<Activity> activity(UUID courseId, Collection<UUID> studentIds);

  interface Totals {
    long getSessionsCompleted();

    long getAttemptsGraded();

    BigDecimal getAverageScore();
  }

  interface Day {
    LocalDate getDate();

    BigDecimal getAverageScore();

    long getAttempts();
  }

  interface Recent {
    UUID getAttemptId();

    String getQuestionStem();

    UUID getTopicId();

    BigDecimal getScore();

    Instant getGradedAt();
  }

  interface Activity {
    UUID getStudentId();

    long getAttemptsGraded();

    Instant getLastActiveAt();
  }
}
