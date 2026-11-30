create table grade (
    id            uuid primary key,
    attempt_id    uuid not null references attempt (id),
    source        varchar(32) not null check (source in ('AUTO', 'AI', 'HUMAN')),
    score         numeric(5,2) not null check (score between 0 and 100),
    feedback      text,
    per_criterion jsonb,
    misconceptions jsonb,
    grader_id     uuid references app_user (id),
    prompt_version varchar(64),
    model         varchar(64),
    created_at    timestamptz not null
);

create index grade_attempt_created_idx on grade (attempt_id, created_at desc);
