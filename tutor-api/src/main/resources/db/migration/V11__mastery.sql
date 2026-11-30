create table topic_mastery (
    student_id      uuid          not null references app_user (id),
    topic_id        uuid          not null references topic (id),
    mastery         numeric(4,3)  not null check (mastery between 0 and 1),
    attempts        int           not null check (attempts > 0),
    last_attempt_id uuid,
    created_at      timestamptz   not null,
    updated_at      timestamptz   not null,
    primary key (student_id, topic_id)
);

-- Project grades stored before topic mastery was introduced.
with recursive effective_grades as (
    select distinct on (a.id)
        a.id as attempt_id, a.student_id, q.topic_id, g.score,
        min(g.created_at) over (partition by a.id) as first_graded_at,
        g.created_at as effective_graded_at
    from attempt a
    join question q on q.id = a.question_id
    join grade g on g.attempt_id = a.id
    where a.status = 'GRADED'
    order by a.id, (g.source = 'HUMAN') desc, g.created_at desc, g.id desc
), ordered_grades as (
    select *,
           row_number() over topic_grades as position,
           count(*) over topic as total,
           max(effective_graded_at) over topic as last_effective_grade_at
    from effective_grades
    window topic as (partition by student_id, topic_id),
           topic_grades as (topic order by first_graded_at, attempt_id)
), projection as (
    select student_id, topic_id, attempt_id, position, total,
           (score / 100)::numeric(36,33) as mastery,
           first_graded_at, last_effective_grade_at
    from ordered_grades
    where position = 1
    union all
    select g.student_id, g.topic_id, g.attempt_id, g.position, g.total,
           (p.mastery + 0.3 * (g.score / 100 - p.mastery))::numeric(36,33),
           p.first_graded_at, p.last_effective_grade_at
    from projection p
    join ordered_grades g
      on g.student_id = p.student_id and g.topic_id = p.topic_id and g.position = p.position + 1
)
insert into topic_mastery (student_id, topic_id, mastery, attempts, last_attempt_id, created_at, updated_at)
select student_id, topic_id, mastery, total, attempt_id, first_graded_at, last_effective_grade_at
from projection
where position = total;
