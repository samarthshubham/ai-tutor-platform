# React app: progress, students and rendering

[`tutor-react/src/features/progress/`](../../../tutor-react/src/features/progress/) and [`tutor-react/src/features/students/`](../../../tutor-react/src/features/students/) hold the class progress pages, the students list, the student page and the assign-practice dialog. These screens are mostly read-only tables and charts, which makes them a good place to look at how React renders lists and what the React Compiler does for them.

## What is in place

| React | File | Angular counterpart |
|---|---|---|
| Class progress, with and without a course in the URL | [`ClassProgressPage.tsx`](../../../tutor-react/src/features/progress/ClassProgressPage.tsx), [`ClassProgress.tsx`](../../../tutor-react/src/features/progress/ClassProgress.tsx) | `class-progress-page.ts` |
| Topic and student tables, sortable | [`ClassTables.tsx`](../../../tutor-react/src/features/progress/ClassTables.tsx) | `class-tables.ts` |
| Students list (tutor and parent) | [`StudentListPage.tsx`](../../../tutor-react/src/features/students/StudentListPage.tsx), [`StudentCard.tsx`](../../../tutor-react/src/features/students/StudentCard.tsx) | `student-list.ts`, `student-card.ts` |
| Student page with course tabs | [`StudentPage.tsx`](../../../tutor-react/src/features/students/StudentPage.tsx) | `student-page.ts` |
| Assign practice | [`AssignPracticeDialog.tsx`](../../../tutor-react/src/features/students/AssignPracticeDialog.tsx) | `assign-practice-dialog.ts` |
| Shared loading helpers | [`student-data.ts`](../../../tutor-react/src/features/students/student-data.ts) | `student-data.ts` |

## Decisions and trade-offs

- **Sorted rows are computed during render.** `ClassTables` keeps only the sort key and direction in state, and builds the sorted copy of the rows each render. Storing the sorted array in state as well would be duplicated state that can drift from the query data.
- **No hand-written `useMemo`, `useCallback` or `memo`.** The React Compiler runs in the build ([`vite.config.ts`](../../../tutor-react/vite.config.ts)) and memoizes values and JSX that depend only on unchanged inputs. A class of about 30 students sorts in well under a millisecond, so a manual `useMemo` would only add noise. The Profiler check in E11-S13 is where any hand-written memo has to earn its place.
- **Stable keys from ids.** Every list uses the record id as `key`, never the index. Sorting then moves the existing rows instead of recreating them, and focus stays on the sort button that was pressed.
- **One query loads a page's whole view model.** The student page loads courses, mastery per enrolled course and the student's profile in one `queryFn`. The page needs all of them to decide whether the student is visible at all, and an unknown student shows "not found" instead of three half-empty sections.
- **404 means "not enrolled", not an error.** `enrolledMastery` treats a 404 from the mastery endpoint as "not enrolled in this course" and skips the course. Any other error still fails the query, so a broken API is not shown as "no courses".
- **A link can choose the course, the page keeps the choice.** `/courses/:courseId/progress` and the student page's `?courseId=` open a given course. After that, the picker and the tabs keep the choice in component state, as Angular does. The student page stores it with the student id, so it resets when another student opens.
- **The dialog is controlled by the page.** `StudentPage` owns `assigning` and renders `AssignPracticeDialog` only while it is open, so every opening starts with a fresh form.

## Concepts to explain

- **Render is a pure function of props and state.** Sorting and filtering in render is fine as long as it has no side effects. `[...rows].sort()` copies first, because sorting query data in place would change the cache.
- **What the compiler memoizes.** It caches the result of a component's expressions per input, like an automatic `useMemo` on every value. It skips code that breaks the rules of React, which is why the lint rule for those rules stays on.
- **Derived state vs duplicated state.** If a value can be computed from props or state, compute it. Keep only what the user chose (the sort key, the selected course) in state.
- **SVG in JSX.** The score trend in [`ScoreTrend.tsx`](../../../tutor-react/src/features/progress/ScoreTrend.tsx) is plain SVG elements built from the data in render, with a table of the same numbers for screen readers.

## Questions

**When would you add `memo` to `StudentCard`?**
Only when the Profiler shows the cards re-rendering often and taking a noticeable share of a frame. With the compiler on, the parent's JSX for unchanged cards is already reused, so `memo` would usually change nothing.

**Why not one query per section of the student page?**
The sections are not independent. Visibility depends on the profile, the tabs depend on the enrollments, and both need the course list. One query gives one loading state and one error state for the page ([`StudentPage.test.tsx`](../../../tutor-react/src/features/students/StudentPage.test.tsx)).

**How is a parent kept to their own children?**
The API returns only the parent's linked students, and the page shows "not found" for any other id. The test for an unknown student checks that nothing of that student is rendered ([`StudentPage.test.tsx`](../../../tutor-react/src/features/students/StudentPage.test.tsx)).
