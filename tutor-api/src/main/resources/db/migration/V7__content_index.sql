create table vector_store (
    id uuid default gen_random_uuid() primary key,
    content text not null,
    metadata json not null,
    embedding vector(768) not null
);

create index vector_store_embedding_idx on vector_store using hnsw (embedding vector_cosine_ops);
create index vector_store_lesson_idx on vector_store ((metadata ->> 'lessonId'));

create table lesson_index (
    lesson_id uuid primary key references lesson (id),
    version int not null,
    status varchar(32) not null check (status in ('INDEXING', 'INDEXED', 'FAILED')),
    chunk_count int not null,
    error varchar(500),
    indexed_at timestamptz,
    created_at timestamptz not null,
    updated_at timestamptz not null
);
