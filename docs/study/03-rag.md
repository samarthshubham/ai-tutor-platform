# Lesson retrieval and indexing

## What it does

- Turns a published lesson into chunks suitable for semantic search.
- Stores a vector and course, topic and lesson metadata with each chunk.
- Retrieves text using a query embedding and metadata filters.
- Exposes a visible indexing state for each published revision.
- Provides lesson context for question generation, grading and tutor chat.

## How it works

1. In seeded Grade 8 Science, the Photosynthesis lesson `How plants make food` contains a passage explaining that chlorophyll reflects or transmits more green light. [`LessonService.publish`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/service/LessonService.java) emits the lesson ID and version. See [the actual lesson](../../tutor-web/apps/seed-demo-data/src/content/photosynthesis.md).
2. [`LessonIndexingListener.published`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/service/LessonIndexingListener.java) queues the committed event, and [`LessonIndexingWorker.index`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/service/LessonIndexingWorker.java) loads the version to index.
3. [`SpringAiContentIndexer.index`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/rag/SpringAiContentIndexer.java) calls [`MarkdownChunker.split`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/rag/MarkdownChunker.java), embeds the chunks and sends vectors and metadata to [`LessonVectorWriter.replace`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/rag/LessonVectorWriter.java). Index status is tied to the published version.
4. As `student1`, use the seeded Science course UUID and ask `Why are leaves green?` through [`ContentSearchController.search`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/web/ContentSearchController.java). That method checks course visibility and calls [`SpringAiContentSearch.search`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/rag/SpringAiContentSearch.java). pgvector searches the allowed course by similarity. The endpoint maps matches to chunks from currently published lessons, which can include the chlorophyll passage in this seed lesson. Ranking depends on the embedding profile.

With the Grade 8 Science course UUID from `GET /api/courses`, send `POST /api/content-search` with that `courseId`, the `query` “Why are leaves green?” and `topK` set to 5. Add the lesson’s `lessonId` to isolate this example. A returned chunk contains `lessonTitle`, `text` and `score`. Use the same lesson ID in the teacher’s `GET /api/lessons/{id}/index-status` to see the indexed version.

## Key code to read first

- [`LessonIndexingWorker`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/service/LessonIndexingWorker.java)
- [`SpringAiContentIndexer`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/rag/SpringAiContentIndexer.java)
- [`SpringAiContentSearch`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/rag/SpringAiContentSearch.java)
- [`ContentSearchController`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/web/ContentSearchController.java)
- [`LessonVectorWriter`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/rag/LessonVectorWriter.java)

## Why this design

PostgreSQL already holds lesson and ownership data. pgvector keeps similarity search in the same infrastructure, with metadata filters on the query. A separate vector service would have independent scaling and indexing controls but would introduce a second datastore to operate and synchronize. Local and hosted chat profiles share the Ollama embedding model. Fake and real vectors should use separate data or be reindexed. See [ADR 0001](../adr/0001-modular-monolith.md), [ADR 0003](../adr/0003-provider-by-profile.md) and [ADR 0004](../adr/0004-async-ai-work.md).

## What can go wrong and how the code handles it

If indexing cannot run or return valid embeddings, the reported index state lets staff retry. A search with no above-threshold match returns an empty list. Republishing replaces a lesson's vectors, and archiving removes its chunks. See [`LessonIndexService.reindex`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/service/LessonIndexService.java) and [`LessonVectorWriter.remove`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/rag/LessonVectorWriter.java).

## What I would change at larger scale

I would measure retrieval relevance and per-course latency before changing vector infrastructure. Then I would test a mix of keyword and vector search against a labeled set, especially for short scientific terms and exact phrases. An embedding upgrade would require a versioned rebuild and a measured cutover.

## Interview questions

1. **What is an embedding in this project?** A vector representation of lesson or query text used for similarity search. See [`SpringAiTextEmbedder`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/rag/SpringAiTextEmbedder.java).
2. **Why chunk Markdown?** Smaller passages give retrieval a more specific match and give prompts less unrelated text. See [`MarkdownChunker.split`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/rag/MarkdownChunker.java).
3. **Why filter by course before search?** Semantic relevance alone says nothing about permissions. [`SpringAiContentSearch.filter`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/rag/SpringAiContentSearch.java) receives the authorized course IDs.
4. **How do you find material from just one lesson?** [`SpringAiContentSearch.filter`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/rag/SpringAiContentSearch.java) combines course membership in the query filter with an optional lesson ID.
5. **Failure. What happens after a transient indexing failure?** Index status exposes the problem and [`LessonIndexService.reindex`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/service/LessonIndexService.java) queues another attempt for the current published version.
6. **Failure. What if every match is below the threshold?** [`SpringAiContentSearch.search`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/rag/SpringAiContentSearch.java) returns an empty list. A generation request that needs lesson context then fails in [`SpringAiQuestionGenerator.generate`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/generation/SpringAiQuestionGenerator.java).
7. **What changes when chat providers switch?** The configured chat provider changes. The real profiles share the same embedding space, so real-profile lesson vectors can be reused. See [`AiConfig`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/config/AiConfig.java) and [ADR 0003](../adr/0003-provider-by-profile.md).
8. **How are stale chunks removed?** [`LessonVectorWriter.replace`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/rag/LessonVectorWriter.java) clears the old vectors for the lesson before writing the new ones. Archival calls [`LessonVectorWriter.remove`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/rag/LessonVectorWriter.java).
