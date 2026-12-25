# React app: courses, lessons, forms and mutations

[`tutor-react/src/features/courses/`](../../../tutor-react/src/features/courses/), [`lessons/`](../../../tutor-react/src/features/lessons/) and [`admin-review/`](../../../tutor-react/src/features/admin-review/) hold the course list and detail pages, the lesson reader and editor, and the admin review queue.

## What is in place

| React | File | Angular counterpart |
|---|---|---|
| Course list, new-course form | [`CourseListPage.tsx`](../../../tutor-react/src/features/courses/CourseListPage.tsx), [`NewCourseForm.tsx`](../../../tutor-react/src/features/courses/NewCourseForm.tsx) | `course-list.ts` |
| Student cards, continue card | [`StudentCourseCard.tsx`](../../../tutor-react/src/features/courses/StudentCourseCard.tsx), [`ContinuePracticeCard.tsx`](../../../tutor-react/src/features/courses/ContinuePracticeCard.tsx) | `student-course-card.ts`, `continue-practice-card.ts` |
| Course detail with tabs | [`CourseDetailPage.tsx`](../../../tutor-react/src/features/courses/CourseDetailPage.tsx), `LessonsTab`, `TopicsTab`, `StudentsTab` | `course-detail.ts` with `mat-tab-group` |
| Content search | [`CourseContentSearch.tsx`](../../../tutor-react/src/features/courses/CourseContentSearch.tsx) | `course-content-search.ts` |
| Lesson reader and actions | [`LessonReaderPage.tsx`](../../../tutor-react/src/features/lessons/LessonReaderPage.tsx), [`LessonActions.tsx`](../../../tutor-react/src/features/lessons/LessonActions.tsx) | `lesson-reader.ts`, `lesson-actions.ts` |
| Request-changes dialog | [`RequestChangesDialog.tsx`](../../../tutor-react/src/features/lessons/RequestChangesDialog.tsx) | `ng-template` opened with `MatDialog` |
| Index status chip | [`LessonIndexChip.tsx`](../../../tutor-react/src/features/lessons/LessonIndexChip.tsx) | `lesson-index-chip.ts` (RxJS `timer` polling) |
| Lesson editor | [`LessonEditorPage.tsx`](../../../tutor-react/src/features/lessons/LessonEditorPage.tsx) | `lesson-editor.ts` with `canDeactivate` |
| Review queue | [`AdminReviewPage.tsx`](../../../tutor-react/src/features/admin-review/AdminReviewPage.tsx) | `admin-review.ts` |

## Decisions and trade-offs

- **react-hook-form with Zod schemas.** A Zod schema states each form's rules once (`title` trimmed, 1–200 characters; grade 1–12) and gives the TypeScript type with `z.infer`. `zodResolver` connects it to react-hook-form, which keeps input values in refs, so typing does not re-render the page. Angular's reactive forms hold the same rules as `Validators` on each control. Simple one-field searches (teacher and student search) stay as `useState`, because a form library adds nothing there.
- **One mutation per group of related actions.** Adding, renaming and deleting topics share one `useMutation` with a union argument (`{ kind: 'add' | 'update' | 'delete' }`). There is one busy flag and one error banner, and Retry replays the last call with `mutation.variables`, which is what Angular's `Mutation` class does.
- **Invalidate after a mutation, not optimistic updates.** Lesson status changes go through review rules on the server, so the page waits for the server's answer. `useLessonTransition` writes the returned lesson into the cache with `setQueryData` and invalidates the review queue and the course's lesson lists by key prefix (`['courses', id, 'lessons']`). Optimistic updates suit actions that almost never fail and have no server-side rules, such as marking a notification read.
- **Dependent queries.** The editor loads the lesson first and the course second (`enabled: courseId !== undefined`). Angular chains them with `switchMap`.
- **State in the URL.** The course tab (`?tab=topics`), the lesson page (`?page=1`) and the content search (`?search=…`) are search params, so a reload or a shared link opens the same view. State that should not survive a reload, such as a half-typed topic name, stays in the component.
- **Polling with `refetchInterval`.** The index chip polls every 2 seconds while a lesson is indexing and stops after 2 minutes. After Reindex, the server can still report the old failure until a worker takes the job, so the chip shows "Indexing" until the status changes. This is the same rule as Angular's RxJS pipeline, but written as derived state.
- **Leave guard and redirect.** `useUnsavedChangesBlocker` asks before leaving a dirty editor. After the first save, the editor resets the form inside `flushSync` before it navigates to the edit URL, so the guard already sees a clean form and does not block the app's own redirect.
- **Class progress tab.** Angular's course page has a fourth tab for class progress. It arrives with the progress screens in E11-S9.

## Concepts to explain

- **Controlled and uncontrolled inputs.** react-hook-form's `register` leaves inputs uncontrolled and reads them through refs. MUI's `TextField` forwards its `ref` to the outer `div`, so [`textField()`](../../../tutor-react/src/ui/form.ts) passes it as `inputRef`. The topic picker is a `Controller`, because MUI's `Select` is a custom component, not a native input.
- **`useWatch` instead of `watch`.** `watch()` returns a function that the React Compiler cannot memoize safely, and the lint rule flags it. `useWatch` subscribes to one field, so only the word count and preview update while typing.
- **Keys reset state.** `<LessonEditor key={lesson?.id ?? 'new'}>` mounts a fresh form when the editor moves from a new lesson to the saved one. React's rule: a different key means a new component with new state.
- **Adjusting state during render.** The index chip clears its remembered failure during render, as soon as the status changes, instead of in an effect. React recommends this pattern over an effect that sets state.

## Questions

**Why not keep form values in `useState`?**
Every keystroke would re-render the whole editor, preview included. react-hook-form re-renders only what reads a changed value ([`LessonEditorPage.test.tsx`](../../../tutor-react/src/features/lessons/LessonEditorPage.test.tsx) checks the live preview and word count).

**What does invalidating by key prefix give you?**
One call refreshes every page of a list. `invalidateQueries({ queryKey: ['courses', id, 'lessons'] })` marks all of that course's lesson pages as stale, and the visible ones refetch. The keys are built in one place, [`query-keys.ts`](../../../tutor-react/src/api/query-keys.ts), so parents and children always share a prefix.

**How does the same e2e scenario run on both apps?**
`lesson-workflow.feature` finds fields through their `<label for>` (`fieldLabelled`), the staff bar by `aria-label="Staff view"`, and review cards by `data-testid="review-card"`. Angular Material and MUI both render real labels and ARIA roles, so neither app needs special cases.
