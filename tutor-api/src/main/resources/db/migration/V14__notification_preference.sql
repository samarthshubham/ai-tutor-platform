create table notification_preference (
    user_id uuid primary key references app_user (id),
    email_enabled boolean not null default true,
    muted_types jsonb not null default '[]',
    created_at timestamptz not null,
    updated_at timestamptz not null
);

create index notification_pending_email_idx on notification (created_at) where emailed_at is null;
