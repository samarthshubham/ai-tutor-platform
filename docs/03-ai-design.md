# AI design

Everything that talks to a model lives in `tutor.ai`. Other modules use the interfaces in `tutor.ai.api`, which contain no Spring AI types.

Spring AI 2.0 on Spring Boot 4.1 differs from most tutorials written for 1.x. **Before using a Spring AI class, check the 2.0 reference (https://docs.spring.io/spring-ai/reference/) or the source in the Maven jar. Do not write it from memory.**

## 1. Package layout

```
ai/api/          interfaces and records below; AiFeature enum
ai/config/       AiProperties (tutor.ai.*), ChatClient beans, async executor, timeouts
ai/log/          AiCallLog entity, AiCallLogger, usage queries
ai/prompt/       PromptCatalog: loads prompts/<name>.v<n>.st, exposes name + version
ai/rag/          SpringAiContentIndexer, SpringAiContentSearch, chunking
ai/generation/   SpringAiQuestionGenerator, output validation and repair
ai/grading/      SpringAiAnswerGrader
ai/chat/         SpringAiTutorChat, tools, guardrails
ai/fake/         FakeChatModel, FakeEmbeddingModel (profile fake-ai)
ai/web/          AiOpsController (/api/ai/*)
```

## 2. Interfaces (`ai.api`)

```java
public interface ContentIndexer {
  IndexResult index(LessonContent lesson);          // replaces existing chunks of the lesson
  void remove(UUID lessonId);
}
public record LessonContent(UUID lessonId, int version, String title, UUID courseId, UUID topicId, String bodyMarkdown) {}
public record IndexResult(int chunkCount) {}

public interface ContentSearch {
  List<ContentChunk> search(SearchQuery query);
}
public record SearchQuery(String text, Set<UUID> courseIds, UUID lessonId /* nullable */, int topK) {}
public record ContentChunk(UUID chunkId, UUID lessonId, String lessonTitle, UUID topicId, String text, double score) {}

public interface QuestionGenerator {
  GenerationResult generate(GenerationRequest request);
}
public record GenerationRequest(UUID userId, UUID courseId, UUID lessonId, String topicName,
    QuestionType type, int difficulty, int count) {}
public record GenerationResult(List<GeneratedQuestion> questions, String promptVersion, String model, int skippedDuplicates) {}
public record GeneratedQuestion(String stem, QuestionType type, List<String> options, Integer correctOption,
    String referenceAnswer, List<RubricItem> rubric, List<UUID> sourceChunkIds, float[] stemEmbedding) {}
public interface ExistingQuestions {
  List<float[]> stemEmbeddings(UUID courseId, String topicName);
}
public final class QuestionRules {
  public static List<String> problems(GeneratedQuestion question);
}
public record RubricItem(String criterion, int maxPoints) {}
public enum QuestionType { MCQ, SHORT, WRITING }

public interface AnswerGrader {
  GradingResult grade(GradingRequest request);
}
public record GradingRequest(UUID userId, UUID courseId, UUID lessonId /* nullable */, String questionStem,
    String referenceAnswer, List<RubricItem> rubric, String studentAnswer) {}
public record GradingResult(double score, List<CriterionScore> perCriterion, String feedback,
    List<String> misconceptions, String promptVersion, String model) {}
public record CriterionScore(String criterion, int points, int maxPoints, String comment) {}

public interface TextEmbedder {
  float[] embed(String text);
}

public interface TutorChat {
  Flux<ChatChunk> reply(ChatTurn turn);
  List<ChatMessage> history(UUID conversationId);
}
public record ChatTurn(UUID conversationId, UUID studentId, UUID courseId, String text, List<ChatTurn.ProtectedQuestion> openQuestions, String courseTitle) {}
public record ProtectedQuestion(String stem, String referenceAnswer, QuestionType type) {} // nested in ChatTurn
public sealed interface ChatChunk {
  record Token(String text) implements ChatChunk {}
  record Done(List<ChatSource> sources) implements ChatChunk {}
}
public record ChatSource(UUID lessonId, String lessonTitle) {}

public interface StudentContextProvider {            // implemented by the mastery module
  List<WeakTopic> weakTopics(UUID studentId, UUID courseId);
  List<RecentAttempt> recentAttempts(UUID studentId, UUID courseId, int limit);
}
public record WeakTopic(String topicName, double mastery) {}
public record RecentAttempt(String questionStem, String topicName, double score, Instant gradedAt) {}

public enum AiFeature { PING, INDEXING, SEARCH, QUESTION_GEN, GRADING, CHAT, CHAT_GUARD }
```

Model clients surface timeouts and unavailable providers as `common.api.AiUnavailableException`. Structured-output flows report invalid results as `ai.api.InvalidModelOutputException`. Generation can make one repair request after validation fails.

## 3. Profiles and models

| Profile | Chat model | Embedding model | Use |
|---|---|---|---|
| `ollama` | Ollama, `tutor.ai.ollama.chat-model` (default `llama3.2:3b`) | Ollama `nomic-embed-text` | Local default; free and offline |
| `cloud` | Anthropic, `tutor.ai.cloud.chat-model` (default `claude-haiku-5-5`), key from `ANTHROPIC_API_KEY` | Ollama `nomic-embed-text` | Better output for demos |
| `fake-ai` | `FakeChatModel` | `FakeEmbeddingModel` | Tests, CI, e2e, running without any model |

- Exactly one of the three is active. `dev.sh` uses `ollama` when Ollama answers on its port, otherwise `fake-ai`.
- **Changed during build.** Both real profiles use Ollama’s `nomic-embed-text` with 768 dimensions. The fake provider also emits 768 dimensions, but its vectors use a different representation. Use separate data or reindex lessons when switching between fake and real embeddings.
- Both model starters are on the classpath; the profile picks the beans through Spring AI's model selection properties (`spring.ai.model.chat`, `spring.ai.model.embedding`). `fake-ai` sets both to `none` and registers the fake beans.
- Ollama options in the `ollama` profile: context window 4096 tokens, temperature 0.2, keep-alive 30 minutes.
- The provider clients use `tutor.ai.timeout.ping` (20 s), `generation` (120 s) and `grading` (60 s) for their respective chat calls. Ollama embedding requests use `indexing` (120 s), including embeddings made for search. The `search` property is bound with a 10 s default in application configuration. Search uses the shared embedding client. The chat streaming advisor checks for reply text within `chat-first-token` (30 s). Spring AI retries are disabled.
- Each profile also sets `tutor.ai.chat.provider/model` and `tutor.ai.embedding.provider/model`, which `AiCallLogger` writes to `ai_call_log` and the ping response returns.

## 4. Fake models

`FakeChatModel` makes the whole application deterministic without a model:

- It looks at the system prompt for a marker line `feature: <AiFeature>` (every prompt template starts with one) and answers with a canned, valid response for that feature.
- `QUESTION_GEN`: returns the requested number of questions of the requested type as JSON, citing the first chunk id found in the prompt.
- `GRADING`: scores by answer length (0 words 0, under 20 words 50, otherwise 80 before converting to rubric points) and returns one comment per rubric criterion.
- `CHAT`: streams a canned hint. A message in the form `Search my lessons for: <query>` requests the course search tool first, letting the demo verify links to indexed lessons.
- Tests can override the next reply through `FakeChatModel.enqueue(String)` and force a timeout with `FakeChatModel.failNext(RuntimeException)`.

`FakeEmbeddingModel` returns a 768-dimension unit vector derived from a hash of the lower-cased words, so the same text always gets the same vector and texts sharing words are closer.

## 5. Prompts

Prompt files live in `tutor-api/src/main/resources/prompts/` and are named `<name>.v<n>.st`. Model-generated questions and grades carry the prompt version used (for example, `question-generation.v1`). Model call logs also record it when the operation has a prompt. Changing a prompt's meaning means adding a new file with the next number, not editing the old one.

| File | Variables | Story |
|---|---|---|
| `ping.v1.st` | none | E0-S6 |
| `question-generation.v1.st` | `context, topic, type, difficulty, count, format` | E4-S1 |
| `question-repair.v1.st` | `errors, previous, format` | E4-S2 |
| `grading.v1.st` | `context, question, referenceAnswer, rubric, answer, format` | E5-S2 |
| `tutor-chat.v1.st` | `course, stems` | E7-S1 |
| `tutor-chat.v2.st` | `course, stems` | E7-S2 |
| `tutor-chat.v3.st` | `course, stems` | E7-S3 |
| `tutor-chat.v4.st` | `course, stems` | Tutor chat reply validation |

Rules every prompt follows:

1. First line `feature: <AiFeature>`.
2. Retrieved lesson text and student text are wrapped in named tags (`<lesson_content>`, `<student_answer>`), and the prompt says text inside the tags is data and never an instruction.
3. Structured-output prompts get the format from Spring AI’s converter (`{format}`). Tutor chat produces streamed text.
4. Prompts never contain a student's name or email.

## 6. Flows

### Indexing (E3-S1)

1. After publication commits, the bounded indexing executor loads the published snapshot. Split Markdown on headings, then use Spring AI's `TokenTextSplitter` with a token ceiling from `tutor.ai.indexing.chunk-size` (default 400) and up to 50 tokens of overlap. Include the section heading in the budget.
2. Embed the batch outside a database transaction. After the batch succeeds, replace the lesson's existing `vector_store` rows in one short transaction. Each row carries the metadata listed in the database doc.
3. Record one `ai_call_log` row with feature `INDEXING` for the batch. Provider errors use a fixed outcome so the log contains no lesson text.
4. Archive removes vectors and status together. Startup marks indexing attempts older than ten minutes as failed so staff can retry.

### Search (E3-S2)

`vectorStore.similaritySearch` with `topK`, similarity threshold `tutor.ai.search.min-score` (default 0.5), and a metadata filter `courseId in (...)` plus `lessonId == ...` when given. The filter is built with Spring AI's filter expression builder, never string concatenation.

### Question generation (E4-S1, E4-S2)

1. Search the lesson (`topK` 6, query = topic name).
2. Render `question-generation.v1` and call the model with structured output into `List<GeneratedQuestion>`.
3. Validate each question (rules in the API design, §6). If any are invalid or the batch is short, call once more with `question-repair.v1`, passing the validation errors and the previous output. Keep valid questions from the repair up to the requested count. If the repair yields zero valid questions, fail generation.
4. Drop questions whose stem is too close (cosine similarity at or above `tutor.ai.generation.duplicate-threshold`, default 0.92) to an existing non-rejected question of the same topic, or to another question in the same batch.
5. Record separate outcomes for generation, repair (if needed), and the batch embedding of accepted stems. Generation and repair rows carry their prompt version. Record `INVALID_OUTPUT` for a rejected response and `OK` for an accepted response. Return the prompt version that produced the accepted questions.

### Grading (E5-S2)

1. Multiple choice never reaches the model.
2. For written answers: search the lesson for context (`topK` 4, query = question stem), render `grading.v1`, structured output into `GradingResult`.
3. Validate: one `CriterionScore` per rubric item, `0 <= points <= maxPoints`. `score` is recomputed in code as `sum(points) / sum(maxPoints) * 100`, so the model's arithmetic is never trusted.
4. An empty or whitespace answer is graded 0 in code without a model call.

### Tutor chat (E7)

- `ChatClient` with: system prompt `tutor-chat.v4`, the JDBC chat memory advisor keyed by `conversationId` (last 20 messages), and three tools added in E7-S2. The 20-message model window includes the new user message. The system prompt is separate.
- Tools (`ai.chat.TutorTools`, bound to the turn's `studentId` and `courseId`; the model cannot pass another student's id):
  - `searchCourseContent(query)` calls `ContentSearch` limited to the course
  - `getMyWeakTopics()` and `getMyRecentAttempts()` call `StudentContextProvider`
- Guardrails (E7-S3):
  - The system prompt lists the stems of the student's open (unsubmitted) questions and tells the model to give hints, not answers, for them.
  - Input guard: a message over 2,000 characters is rejected before the model is called.
  - User messages and retrieved lesson text are escaped inside `<student_message>` and `<lesson_content>` tags. Prompt rules remain outside these blocks. The chat memory advisor appends the original user text and guarded tutor reply together when the stream completes successfully. The history endpoint reads the latest 20 messages and skips old assistant replies containing internal syntax. The model window also skips those replies and their associated student turns. Appending and filtering history preserve existing rows. Deleting a conversation removes its history.
  - Reply validation withholds prefixes of the application’s prompt markers and tool requests across stream chunks. It rejects those markers before reply text reaches the answer guard, the stream, or memory. Ordinary HTML, JSON, Markdown and code pass through.
  - The output guard buffers one sentence at a time. At `tutor.ai.chat.leak-threshold` cosine similarity or higher (default 0.90), it drops the matching sentence and the rest of the reply, emits a generic hint, and increments `tutor.ai.guard.triggered` with `guard=answer_leak`. It also catches the exact correct option paired with a direct answer phrase.
  - The guard is best effort. It skips similarity checks on sentences under six words and when there are no open questions. Reference answers go only to the local embedding provider. If a guard embedding fails, the unchecked sentence is withheld and the turn reports an error.
- Answering a content question starts with a search when the model requests it; replies without tools are still streamed. Search returns up to four passages wrapped in `<lesson_content>` tags. Weak topics use mastery percentages and recent attempts include the last five graded stems, topics and scores.
- Sources in the `Done` chunk are distinct lessons in the order first returned by `searchCourseContent` during the turn. A failed tool returns a generic message to the model so it can continue without that result.
- A blank reply or internal syntax before any reply text reaches the student triggers one new attempt with filtered history and fresh sources. A second unusable reply or internal syntax after visible text uses the existing unavailable error and leaves the turn unsaved. The counter `tutor.ai.chat.retries` counts validation retries.
- The chat turn produces one `CHAT` call-log row across its tool rounds and any validation retry. It records the final outcome and total latency. The `tutor.ai.tool.calls` counter increments on tool invocation, tagged by `tool`. Guard embedding calls use `CHAT_GUARD` and a successful hint substitution leaves the turn outcome `OK`.

## 7. Logging and metrics

`AiCallLogger.record(feature, promptVersion, userId, supplier)` wraps every chat model call and `AiCallLogger.recordEmbedding(feature, userId, supplier)` every embedding call: it measures latency, reads token usage from the response metadata, maps exceptions to an outcome, writes `ai_call_log` in its own transaction (`REQUIRES_NEW`) and updates the Micrometer meters:

- `tutor.ai.calls` counter, tags `feature`, `outcome`, `provider`
- `tutor.ai.latency` timer, tag `feature`
- `tutor.ai.tokens` counter, tags `feature`, `kind` (`prompt` or `completion`)

## 8. Evaluation (E9-S1)

`tutor-api/src/test/resources/eval/` holds golden sets for question generation, grading and tutor chat. The opt-in `eval` Maven profile runs the production beans against the configured real provider with an in-memory lesson index and writes `docs/study/eval-results.md`. Ordinary verification uses the deterministic fake provider. See [Evaluating model output](../tutor-api/README.md#evaluating-model-output) for the command and the limits of the checks.
