create table chat_conversation (
    id          uuid primary key,
    student_id  uuid not null references app_user (id),
    course_id   uuid not null references course (id),
    title       varchar(200),
    created_at  timestamptz not null,
    updated_at  timestamptz not null
);

create index chat_conversation_student_idx on chat_conversation(student_id, updated_at desc);

CREATE TABLE IF NOT EXISTS SPRING_AI_CHAT_MEMORY (
    conversation_id VARCHAR(36) NOT NULL,
    content TEXT NOT NULL,
    type VARCHAR(10) NOT NULL CHECK (type IN ('USER', 'ASSISTANT', 'SYSTEM', 'TOOL')),
    "timestamp" TIMESTAMP NOT NULL,
    sequence_id BIGINT NOT NULL
    );

CREATE INDEX IF NOT EXISTS SPRING_AI_CHAT_MEMORY_CONVERSATION_ID_TIMESTAMP_IDX
ON SPRING_AI_CHAT_MEMORY(conversation_id, "timestamp");

CREATE INDEX IF NOT EXISTS SPRING_AI_CHAT_MEMORY_CONVERSATION_ID_SEQUENCE_ID_IDX
ON SPRING_AI_CHAT_MEMORY(conversation_id, sequence_id);

-- Associate memory with a conversation without changing the repository's insert columns.
alter table spring_ai_chat_memory
    add column conversation_uuid uuid generated always as (conversation_id::uuid) stored
        references chat_conversation(id) on delete cascade;
create index spring_ai_chat_memory_conversation_uuid_idx on spring_ai_chat_memory(conversation_uuid);
