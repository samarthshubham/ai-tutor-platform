# Practice and grading

## What it does

- Creates sessions from approved questions and saves drafts.
- Marks objective answers directly and puts written work into background grading.
- Gives feedback and points for each rubric criterion.
- Pushes saved scores to the writing board over Server-Sent Events.
- Keeps an earlier grade when an authorized human overrides it.

## How it works

1. As `student1`, start a self-practice session for the seeded Photosynthesis topic in Grade 8 Science. [`PracticeSessionController.start`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/web/PracticeSessionController.java) delegates to [`SessionService.start`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/SessionService.java). The seeded bank includes the writing question about why a shaded bean seedling may make less sugar. Its two criteria compare available light and connect light energy to glucose production. See [seed questions](../../tutor-web/apps/seed-demo-data/src/demo-questions.ts).
2. [`AttemptController.saveDraft`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/web/AttemptController.java) writes the student's text through [`SessionService.saveDraft`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/SessionService.java). The [seed answer](../../tutor-web/apps/seed-demo-data/src/content/answers/photosynthesis-writing.md) explains that leaves receiving less light energy can make less glucose from carbon dioxide and water.
3. [`PracticeSessionController.submit`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/web/PracticeSessionController.java) calls [`SubmitService.submitSession`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/SubmitService.java). Written work is stored with status `GRADING` and the attempt ID is emitted. [`GradingListener.submitted`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/GradingListener.java) calls [`SubmitService.work`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/SubmitService.java) to prepare the request for [`SpringAiAnswerGrader.grade`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/grading/SpringAiAnswerGrader.java). The grader retrieves published references for the question and requests rubric-aligned JSON.
4. [`GradingPrompt.parse`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/grading/GradingPrompt.java) checks labels and point bounds, recalculates the percentage and retains criterion feedback. [`SubmitService.complete`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/SubmitService.java) saves the result. [`SessionEventPublisher.graded`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/SessionEventPublisher.java) publishes the committed grade to the subscribed session, where the student can read the saved per-criterion result. The exact model score varies, even for the seed answer.

For a repeatable selection, request all four seeded Photosynthesis questions before generating or approving extra questions for that topic with `POST /api/practice-sessions`. Send `mode` as `SELF`, `questionCount` as 4 and the seeded course and topic IDs. Use the writing item’s attempt ID in `PUT /api/attempts/{id}/draft` with the seed answer as `draftText`. Submit the session and open `GET /api/practice-sessions/{id}/events` to receive `attempt-graded`. Fetch the attempt for full feedback.

## Key code to read first

- [`SessionService`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/SessionService.java)
- [`SubmitService`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/SubmitService.java)
- [`GradingListener`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/GradingListener.java)
- [`GradingPrompt`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/grading/GradingPrompt.java)
- [`SessionEventPublisher`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/SessionEventPublisher.java)
- [`GradeOverrideService`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/GradeOverrideService.java)

## Why this design

The submit transaction persists the attempt and ends promptly. Model work after commit avoids holding database locks during retrieval and generation. SSE fits one-way result updates and keeps the client from polling each attempt. Separate human and model grades let a tutor overrule automated feedback while keeping provenance. See [ADR 0004](../adr/0004-async-ai-work.md) and [ADR 0006](../adr/0006-human-review-of-ai-output.md).

## What can go wrong and how the code handles it

An invalid model response is retried once. Further failure changes the attempt to `GRADING_FAILED` and exposes regrade to authorized staff. The already-saved answer stays available. If the live connection drops, the session can read the current saved state and a new subscription receives its current results. See [`GradingListener`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/GradingListener.java), [`AttemptController.regrade`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/web/AttemptController.java) and [`SessionEventPublisher.subscribe`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/SessionEventPublisher.java).

## What I would change at larger scale

I would use durable grading jobs, explicit backpressure per school and a review queue for disputed results. A shared event delivery layer could support SSE across replicas, using the committed grade as the source of truth.

## Interview questions

1. **What persists a draft?** [`SessionService.saveDraft`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/SessionService.java) updates the student's draft only while the attempt is editable.
2. **Why use asynchronous grading for written work?** The provider can take seconds or time out. [`SubmitService.submitSession`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/SubmitService.java) persists the attempt before [`GradingListener.submitted`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/GradingListener.java) starts grading.
3. **Who calculates the displayed score?** [`GradingPrompt.parse`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/grading/GradingPrompt.java) sums validated rubric points and computes the percentage in the application.
4. **Why use SSE?** The browser already has an HTTP connection to receive one-way progress. [`SessionEventPublisher.open`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/SessionEventPublisher.java) checks session visibility before subscribing.
5. **Failure. The provider returns invalid JSON twice. What is recoverable?** [`GradingListener`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/GradingListener.java) uses [`SubmitService.fail`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/SubmitService.java). The submission stays saved and staff can invoke [`AttemptController.regrade`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/web/AttemptController.java).
6. **Failure. A browser disconnects just as the grade arrives. How does it recover?** [`SessionEventPublisher.subscribe`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/SessionEventPublisher.java) reads a fresh snapshot. A normal view request through [`PracticeSessionController.get`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/web/PracticeSessionController.java) also returns committed state.
7. **How does an override affect model provenance?** [`GradeOverrideService.override`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/GradeOverrideService.java) adds a human grade and preserves model feedback in the grade history. Effective-grade selection prefers the human row.
8. **What keeps assessment details private?** [`SessionViewMapper`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/SessionViewMapper.java) maps response fields to the viewer and attempt status. Course and relationship checks happen before the response is mapped.
