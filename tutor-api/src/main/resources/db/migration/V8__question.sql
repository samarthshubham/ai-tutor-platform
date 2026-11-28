create table generation_job (
    id                 uuid         primary key,
    requested_by       uuid         not null references app_user (id),
    course_id          uuid         not null references course (id),
    lesson_id          uuid         not null references lesson (id),
    topic_id           uuid         not null references topic (id),
    type               varchar(32)  not null check (type in ('MCQ', 'SHORT', 'WRITING')),
    difficulty         int          not null check (difficulty between 1 and 5),
    count              int          not null check (count between 1 and 10),
    status             varchar(32)  not null check (status in ('PENDING', 'RUNNING', 'DONE', 'FAILED')),
    created_count      int          not null default 0,
    skipped_duplicates int          not null default 0,
    error              varchar(500),
    created_at         timestamptz  not null,
    started_at         timestamptz,
    finished_at        timestamptz
);

create index generation_job_course_created_idx on generation_job (course_id, created_at desc);
create index generation_job_topic_idx on generation_job (topic_id);

create table question (
    id                 uuid          primary key,
    course_id          uuid          not null references course (id),
    topic_id           uuid          not null references topic (id),
    lesson_id          uuid          references lesson (id),
    generation_job_id  uuid          references generation_job (id),
    type               varchar(32)   not null check (type in ('MCQ', 'SHORT', 'WRITING')),
    difficulty         int           not null check (difficulty between 1 and 5),
    stem               varchar(2000) not null,
    options            jsonb,
    correct_option     int           check (correct_option between 0 and 3),
    reference_answer   text,
    rubric             jsonb,
    source             varchar(32)   not null check (source in ('AI', 'MANUAL')),
    status             varchar(32)   not null check (status in ('DRAFT', 'APPROVED', 'REJECTED', 'RETIRED')),
    prompt_version     varchar(64),
    model              varchar(64),
    source_chunk_ids   jsonb,
    stem_embedding     vector(768),
    reject_reason      varchar(500),
    created_by         uuid          not null references app_user (id),
    reviewed_by        uuid          references app_user (id),
    created_at         timestamptz   not null,
    updated_at         timestamptz   not null,
    version            bigint        not null
);

create index question_course_topic_status_idx on question (course_id, topic_id, status);
create index question_topic_idx on question (topic_id);
create index question_generation_job_idx on question (generation_job_id);
