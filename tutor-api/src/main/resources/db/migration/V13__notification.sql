create table notification (
    id          uuid primary key,
    user_id     uuid not null references app_user (id),
    type        varchar(32) not null,
    title       varchar(200) not null,
    body        varchar(1000) not null,
    link        varchar(300),
    dedupe_key  varchar(200) not null,
    read_at     timestamptz,
    emailed_at  timestamptz,
    created_at  timestamptz not null,
    unique (user_id, dedupe_key)
);

create index notification_user_read_idx on notification (user_id, read_at);
create index notification_user_created_idx on notification (user_id, created_at desc, id desc);
