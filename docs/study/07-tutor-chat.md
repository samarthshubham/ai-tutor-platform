# Tutor chat

## What it does

- Gives a student a conversation within one course.
- Uses tools to search published lesson chunks and read that student's progress context.
- Keeps recent messages for follow-ups and allows the owner to delete a conversation.
- Streams text and adds source links for retrieved lessons.
- Tries to replace open assessment answers with hints.

## How it works

1. Sign in as `student1` and create a conversation using the seeded Grade 8 Science course UUID. [`ChatController.create`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/chat/ChatController.java) and [`ChatService.create`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/chat/ChatService.java) verify course access and create the conversation. Ask `Why do many leaves look green?`.
2. [`ChatController.reply`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/chat/ChatController.java) uses [`ChatService.reply`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/chat/ChatService.java) to check ownership and get open assessment context. [`SpringAiTutorChat.reply`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/chat/SpringAiTutorChat.java) builds a streaming request with the current student's course tools and recent messages.
3. When the provider calls [`TutorTools.searchCourseContent`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/chat/TutorTools.java), it can retrieve the Photosynthesis lesson `How plants make food`. The seeded chlorophyll passage says more green light is reflected or transmitted. [`TutorTools.sources`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/chat/TutorTools.java) collects the lesson ID and title that will appear as a link. See [seed lesson](../../tutor-web/apps/seed-demo-data/src/content/photosynthesis.md).
4. [`AnswerLeakGuard.apply`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/chat/AnswerLeakGuard.java) checks text on turns with open questions. [`ChatController.reply`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/chat/ChatController.java) streams tokens and a final event containing sources. If the model chooses a general answer with no search, ask it explicitly to use the course search tool for the seed lesson.

Use the Grade 8 Science UUID as `courseId` in `POST /api/chat/conversations`. Send the question as `text` in `POST /api/chat/conversations/{id}/messages` using the returned conversation ID. Read `token` events for text and the `done` event for sources. A source for `How plants make food` points to that same seeded lesson.

## Key code to read first

- [`ChatService`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/chat/ChatService.java)
- [`SpringAiTutorChat`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/chat/SpringAiTutorChat.java)
- [`TutorTools`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/chat/TutorTools.java)
- [`AnswerLeakGuard`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/chat/AnswerLeakGuard.java)
- [`ChatController`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/chat/ChatController.java)

## Why this design

Course search is an explicit tool instead of adding every course chunk to every prompt. It can retrieve relevant content when the student needs it and only has access to the caller's course. Model-provided choices still vary. The application wraps search and learner context behind interfaces and uses a code guard outside the prompt to limit answer disclosure. See [ADR 0002](../adr/0002-ai-behind-interfaces.md) and [ADR 0003](../adr/0003-provider-by-profile.md).

## What can go wrong and how the code handles it

A missing reply hits the first-text timeout. An already-running reply conflicts with a second request to the same conversation. The guard works on exact option text and sentence similarity when there is an open question, but the measured local evaluation recorded two disclosures in five protected turns. The model also sometimes emitted tool-call JSON as ordinary text in the README demo. See [`AnswerLeakGuard`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/chat/AnswerLeakGuard.java), [`ChatService.reserve`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/chat/ChatService.java) and [evaluation results](eval-results.md).

## What I would change at larger scale

I would add held-out evaluation cases for paraphrased answers and malformed tool responses, and measure latency as well as disclosure. Before broader deployment, I would evaluate a conservative hint-only path for assessment-adjacent requests. A shared conversation lock would also be necessary for replicas.

## Interview questions

1. **What data reaches the chat model?** The prompt includes course context, recent messages and any context returned by the scoped tools. See [`SpringAiTutorChat.reply`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/chat/SpringAiTutorChat.java) and [`TutorChatPrompt`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/chat/TutorChatPrompt.java).
2. **Why pass the course and student IDs into tool construction?** [`TutorTools`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/chat/TutorTools.java) binds searches and progress queries to that request. Tool text arguments do not select a different student or course.
3. **How does a lesson link reach the UI?** [`TutorTools.sources`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/chat/TutorTools.java) supplies retrieved lesson metadata. [`ChatController.reply`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/chat/ChatController.java) puts it in the stream's final event.
4. **Why keep chat history server-side?** The same conversation can be reopened and later prompts can use recent turns. See [`SpringAiTutorChat.history`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/chat/SpringAiTutorChat.java).
5. **Failure. What if the provider never emits usable text?** [`SpringAiTutorChat`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/chat/SpringAiTutorChat.java)'s `RequireReplyText` handles the first-text deadline, and [`ChatController.reply`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/chat/ChatController.java) translates stream failure to an error.
6. **Failure. What if the guard misses a paraphrase?** [`AnswerLeakGuard`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/chat/AnswerLeakGuard.java) can release text below its threshold. The [evaluation report](eval-results.md) records this failure on protected turns.
7. **What protects an open assessment?** The prompt frames the open question and [`AnswerLeakGuard.apply`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/chat/AnswerLeakGuard.java) checks the response against protected answers before releasing sentence-sized pieces.
8. **Why serialize turns for one conversation?** [`ChatService.reserve`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/chat/ChatService.java) rejects concurrent work to avoid interleaved conversation messages and deletion during a reply.
