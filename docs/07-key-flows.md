# Key flows

## Publish a lesson and build its index

![Publish-to-index sequence](diagrams/publish-to-index.png)

Publishing saves a versioned snapshot. The after-commit listener hands the lesson ID and version to the indexing worker. Embedding runs outside the update transaction. The worker checks the requested version against the published snapshot before embedding. It replaces the old vectors after a successful embedding call and records the result for the lesson status panel.

## Generate and review questions

![Question generation and repair sequence](diagrams/question-generation.png)

The teacher gets a job ID immediately and polls for completion. The worker searches the selected lesson, checks structured output against the question rules and requests one repair when needed. Valid, distinct questions become drafts in the question bank. The teacher decides which questions to approve.

## Submit, grade and update the writing board

![Submission to grade and SSE sequence](diagrams/submit-to-grade.png)

Multiple choice is scored when submitted. A written attempt is graded asynchronously against its rubric. The server validates the criterion points and computes the score before saving. The writing board receives grading events over its session stream and refreshes the affected result.

## Ask the tutor to search a course

![Chat turn with course search sequence](diagrams/chat-turn.png)

The chat endpoint checks conversation ownership and supplies the model with tools scoped to the student's course. When the model requests a search, the tool supplies indexed passages and records their sources. The answer guard checks text before it streams to the browser. The completed turn stores the messages and returns the source links.

The Mermaid sources sit beside the images in [`docs/diagrams/`](diagrams/).
