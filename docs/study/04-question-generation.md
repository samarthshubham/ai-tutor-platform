# Generating practice questions

## What it does

- Starts a background job from a published, indexed lesson.
- Retrieves lesson material to ground each requested batch.
- Validates structure and rejects duplicates or malformed questions.
- Gives the provider one repair attempt when a response fails validation.
- Preserves provenance and sends successful drafts for teacher review.

## How it works

1. As the seed teacher `teacher1`, select Photosynthesis in Grade 8 Science and `How plants make food`. Use the seeded lesson UUID, type `WRITING`, count `1` and a difficulty from 1 to 5. [`GenerationJobController.start`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/web/GenerationJobController.java) requests generation and [`GenerationJobService.start`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/GenerationJobService.java) requires the published version to be indexed. See [seed courses](../../tutor-web/apps/seed-demo-data/src/demo-seed.ts).
2. [`GenerationJobRunner.requested`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/GenerationJobRunner.java) queues the committed job. [`GenerationJobStore.claim`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/GenerationJobStore.java) supplies a request with the lesson, course, topic, type and difficulty. It can claim the pending job once.
3. [`SpringAiQuestionGenerator.generate`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/generation/SpringAiQuestionGenerator.java) retrieves chunks for the selected lesson. The photosynthesis text includes carbon dioxide, water and light. [`QuestionValidator`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/generation/QuestionValidator.java) validates each candidate, while [`DuplicateFilter`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/generation/DuplicateFilter.java) checks stems against existing questions and the current batch. A bad response can use the repair prompt once. See [the lesson text](../../tutor-web/apps/seed-demo-data/src/content/photosynthesis.md).
4. [`GenerationJobStore.complete`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/GenerationJobStore.java) verifies that the claimed version and write scope still hold, then persists generated drafts and updates the job. [`GenerationJobController.get`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/web/GenerationJobController.java) serves the poll result. [`QuestionStore.review`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/QuestionStore.java) records the teacher's approval so a valid draft can enter ordinary practice.

Send `POST /api/question-generation-jobs` with the lesson’s `lessonId`, Photosynthesis `topicId`, `type` set to `WRITING`, `difficulty` set to 3 and `count` set to 1. Poll `GET /api/question-generation-jobs/{id}` using the returned job ID. Inspect generated drafts by `generationJobId` and approve a good draft with `POST /api/questions/{id}/approve`.

## Key code to read first

- [`GenerationJobService`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/GenerationJobService.java)
- [`GenerationJobRunner`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/GenerationJobRunner.java)
- [`SpringAiQuestionGenerator`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/generation/SpringAiQuestionGenerator.java)
- [`QuestionValidator`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/generation/QuestionValidator.java)
- [`GenerationJobStore`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/GenerationJobStore.java)
- [`QuestionStore`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/QuestionStore.java)

## Why this design

A synchronous call would tie the teacher's request to retrieval and potentially two provider calls. A persisted job makes those outcomes explicit. A reusable generator also supports adaptive practice, whose scarce-bank behavior has separate rules. Teachers approve ordinary draft questions because a structurally valid question can still be misleading. See [ADR 0002](../adr/0002-ai-behind-interfaces.md), [ADR 0004](../adr/0004-async-ai-work.md) and [ADR 0006](../adr/0006-human-review-of-ai-output.md).

## What can go wrong and how the code handles it

Invalid output can trigger one repair. If no valid questions survive, [`GenerationJobRunner.run`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/GenerationJobRunner.java) records a failed job with a message to try another. The worker rejects results if the lesson revision or write scope changed while the model was working. A retry creates another job. See [`GenerationJobStore.complete`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/GenerationJobStore.java).

## What I would change at larger scale

I would measure approval and edit rates per prompt version and preserve samples of permitted, reviewed outputs for evaluation. A durable worker queue would let deployments run generation separately and tolerate API restarts. I would keep the teacher's approval as part of the data model.

## Interview questions

1. **What is a generation job?** A record of a teacher's batch request with visible execution status and resulting questions. See [`GenerationJobService.start`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/GenerationJobService.java).
2. **Why require the current published version to be indexed?** A writing question should use the material that students can read. See [`GenerationJobService.start`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/GenerationJobService.java).
3. **What does validation check beyond valid JSON?** [`QuestionValidator`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/generation/QuestionValidator.java) applies rules for fields, type, options and rubrics. [`DuplicateFilter`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/generation/DuplicateFilter.java) checks repeated meaning in stems.
4. **Why store provenance?** The source chunks, model and prompt version let a teacher trace or compare outputs. See [`GenerationJobStore.complete`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/GenerationJobStore.java).
5. **Failure. What if the bad response and repair both fail?** [`GenerationJobRunner.run`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/GenerationJobRunner.java) records failure if the generator throws for invalid output. It can persist a valid subset if the repair leaves usable questions with the required provenance. See [`SpringAiQuestionGenerator.generate`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/generation/SpringAiQuestionGenerator.java).
6. **Failure. What if the lesson changes while generation is running?** [`GenerationJobStore.complete`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/GenerationJobStore.java) checks the claimed revision against current state before inserting drafts.
7. **Why can a manually authored question enter the bank immediately?** The teacher has already authored it. [`QuestionStore.create`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/QuestionStore.java) and [`QuestionStore.review`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/QuestionStore.java) implement the manual and generated paths.
8. **How can CI test this flow without variable provider output?** [`FakeChatModel`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/fake/FakeChatModel.java) returns deterministic responses through the configured model interface. See [ADR 0003](../adr/0003-provider-by-profile.md).
