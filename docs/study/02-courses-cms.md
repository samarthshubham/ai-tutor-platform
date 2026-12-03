# Courses and lesson publishing

## What it does

- Courses group ordered topics and student enrolments.
- A teacher manages content in assigned courses.
- A lesson moves through draft, review and publication.
- A new working revision can coexist with the last published version.
- Archiving hides content while preserving records that refer to it.

## How it works

1. [`CourseController.create`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/course/web/CourseController.java) passes a validated request to [`CourseService.create`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/course/service/CourseService.java), which records the course with the teacher in the caller's school.
2. [`LessonController.create`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/web/LessonController.java) and [`LessonService.create`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/service/LessonService.java) create a draft against a topic in a manageable course. [`LessonService.edit`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/service/LessonService.java) changes the working version and [`LessonService.submit`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/service/LessonService.java) sends it to review.
3. [`LessonController.publish`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/web/LessonController.java) calls [`LessonService.publish`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/service/LessonService.java) as an administrator. The service promotes the selected version and emits `LessonPublished`. The index listener observes the committed event.
4. [`LessonService.revise`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/service/LessonService.java) opens a new draft after publication. [`LessonService.findPublished`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/service/LessonService.java) serves the published pointer while changes are pending. [`LessonService.archive`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/service/LessonService.java) records the archived state and emits a separate event.

## Key code to read first

- [`CourseService`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/course/service/CourseService.java)
- [`CourseAccessPolicy`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/course/service/CourseAccessPolicy.java)
- [`LessonService`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/service/LessonService.java)
- [`Lesson`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/domain/Lesson.java)
- [`LessonVersion`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/domain/LessonVersion.java)

## Why this design

A publication pointer separates mutable authoring from learner-facing content. Overwriting a published lesson in place would make review and rollback harder and invalidate provenance for questions that came from an earlier revision. One database transaction can save state and publish an in-process event. Downstream indexing still needs its own recovery path. See [ADR 0001](../adr/0001-modular-monolith.md) and [ADR 0004](../adr/0004-async-ai-work.md).

## What can go wrong and how the code handles it

An edit can race another change. [`LessonService.flushLesson`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/service/LessonService.java) converts an optimistic locking failure into a conflict so the editor can reload. A pending draft leaves the current published revision available.

## What I would change at larger scale

I would add revision diffs for reviewers and an explicit approval audit trail. If publication had external consumers, I would publish versioned events through a transactional outbox. That would pair committed revisions with durable delivery.

## Interview questions

1. **Why is a topic tied to a course?** The owning course determines whose content can use the topic. [`LessonService.requireTopic`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/service/LessonService.java) checks the relationship when writing.
2. **Why split a lesson and its versions?** Stable lesson identity supports links, while versions preserve the exact content behind a publication. See [`Lesson`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/domain/Lesson.java) and [`LessonVersion`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/domain/LessonVersion.java).
3. **Which revision does a learner see during edits?** [`LessonService.findPublished`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/service/LessonService.java) reads the published revision. [`LessonService.revise`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/service/LessonService.java) creates the separate working draft.
4. **What triggers indexing?** [`LessonService.publish`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/service/LessonService.java) emits a version-specific publication event. [`LessonIndexingListener.published`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/service/LessonIndexingListener.java) handles it after commit.
5. **Failure. What happens when two editors save a losing version?** [`LessonService.flushLesson`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/service/LessonService.java) surfaces the optimistic locking conflict.
6. **Failure. Can a teacher publish by calling the API directly?** [`LessonController.publish`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/web/LessonController.java) authorizes the administrator role at the endpoint. The UI is only one entry point.
7. **Why preserve archived rows?** Existing attempts and question provenance can refer to a lesson. [`LessonService.archive`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/service/LessonService.java) changes state, and [`LessonIndexingListener.archived`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/cms/service/LessonIndexingListener.java) handles vector cleanup.
8. **What limits course visibility?** [`CourseAccessPolicy.canSeeCourse`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/course/service/CourseAccessPolicy.java) delegates to course visibility rules informed by school, teacher, enrolment or linked students.
