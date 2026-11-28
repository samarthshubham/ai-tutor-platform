create table practice_session (
    id            uuid          primary key,
    student_id    uuid          not null references app_user (id),
    course_id     uuid          not null references course (id),
    mode          varchar(32)   not null check (mode in ('SELF', 'ADAPTIVE', 'ASSIGNED')),
    title         varchar(200)  not null,
    status        varchar(32)   not null check (status in ('IN_PROGRESS', 'SUBMITTED', 'GRADED')),
    assigned_by   uuid          references app_user (id),
    due_at        timestamptz,
    average_score numeric(5,2),
    created_at    timestamptz   not null,
    completed_at  timestamptz
);

create index practice_session_student_status_idx on practice_session (student_id, status);
create index practice_session_course_idx on practice_session (course_id);

create table session_item (
    session_id uuid not null references practice_session (id),
    position   int  not null check (position >= 1),
    question_id uuid not null references question (id),
    primary key (session_id, position),
    unique (session_id, question_id)
);

create table attempt (
    id             uuid         primary key,
    session_id     uuid         not null references practice_session (id),
    question_id    uuid         not null references question (id),
    student_id     uuid         not null references app_user (id),
    status         varchar(32)  not null check (status in ('DRAFT', 'GRADING', 'GRADED', 'GRADING_FAILED')),
    draft_text     text,
    answer_text    text,
    selected_option int        check (selected_option between 0 and 3),
    draft_saved_at timestamptz,
    submitted_at   timestamptz,
    created_at     timestamptz  not null,
    version        bigint       not null,
    unique (session_id, question_id)
);

create index attempt_student_question_idx on attempt (student_id, question_id);
