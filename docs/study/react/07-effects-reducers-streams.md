# React app: practice, reducers, effects and streams

[`tutor-react/src/features/practice/`](../../../tutor-react/src/features/practice/) holds the practice list, the start-practice dialog, the writing board, the results page and the grade override dialog. It is the busiest screen in the app: drafts save in the background, grades arrive over a server-sent event stream, and leaving the page must not lose work.

## What is in place

| React | File | Angular counterpart |
|---|---|---|
| Practice list grouped by status | [`PracticeListPage.tsx`](../../../tutor-react/src/features/practice/PracticeListPage.tsx) | `practice-list.ts` |
| Start-practice dialog | [`StartPracticeDialog.tsx`](../../../tutor-react/src/features/practice/StartPracticeDialog.tsx) | `start-practice-dialog.ts` |
| Writing board | [`WritingBoard.tsx`](../../../tutor-react/src/features/practice/WritingBoard.tsx), [`WritingBoardPage.tsx`](../../../tutor-react/src/features/practice/WritingBoardPage.tsx) | `writing-board.ts`, `writing-board-page.ts` |
| Board state | [`board-reducer.ts`](../../../tutor-react/src/features/practice/board-reducer.ts) | signals inside `WritingBoard` and `DraftAutosave` |
| Draft autosave | [`use-draft-autosave.ts`](../../../tutor-react/src/features/practice/use-draft-autosave.ts) | `draft-autosave.ts` |
| Live grades | [`use-grade-updates.ts`](../../../tutor-react/src/features/practice/use-grade-updates.ts) | `grade-updates.ts` |
| Results and grade details | [`PracticeResultsPage.tsx`](../../../tutor-react/src/features/practice/PracticeResultsPage.tsx), [`GradeDetails.tsx`](../../../tutor-react/src/features/practice/GradeDetails.tsx) | `practice-results.ts`, `grade-details.ts` |
| Override dialog | [`GradeOverrideDialog.tsx`](../../../tutor-react/src/features/practice/GradeOverrideDialog.tsx) | `grade-override-dialog.ts` |
| Student progress, mastery bands, score trend | [`ProgressPage.tsx`](../../../tutor-react/src/features/progress/ProgressPage.tsx), [`ProgressSummary.tsx`](../../../tutor-react/src/features/progress/ProgressSummary.tsx), [`ScoreTrend.tsx`](../../../tutor-react/src/features/progress/ScoreTrend.tsx) | `progress-page.ts`, `progress-summary.ts`, `score-trend.ts` |
| Leave guard that saves first | [`use-unsaved-changes-blocker.ts`](../../../tutor-react/src/hooks/use-unsaved-changes-blocker.ts) | `canLeaveBoard` (`CanDeactivateFn`) |

## Decisions and trade-offs

- **One reducer for the board.** The session, the open question, each draft's save status, the submit flag and the last error change together. A submit, for example, sets `busy`, replaces an attempt and may replace the whole session. `useReducer` keeps each change in one named action (`edit`, `saved`, `saveFailed`, `attempt`, `session`), so the rules are a pure function that can be read and tested apart from the screen. Separate `useState` calls would spread those rules across event handlers.
- **Refs for the save queue, state for what is shown.** The debounce timer, the in-flight save promise and the latest answer of each draft live in a ref inside `useDraftAutosave`. They change on every keystroke and must be current inside async code, but they do not draw anything. The reducer only receives what the screen shows: dirty, saving, failed and the saved time. A ref read inside `await` always sees the latest answer. A state value captured by the closure would be stale.
- **Save the latest answer, not each keystroke.** Edits restart a 1.5 s timer. A save loops while the draft is still dirty and compares the answer it sent with the current one, so text typed during a save is saved next instead of being lost or sent twice. Picking another question, hiding the tab and leaving the page flush at once. This is the same algorithm as Angular's `DraftAutosave`.
- **Stream first, polling as fallback.** `useGradeUpdates` opens the session's event stream while an answer is grading. Each event reloads the session, and the loop ends once nothing is grading. If the stream fails or closes early, it polls every 5 s instead. Angular builds the same thing from `concat`, `concatMap` and `takeWhile`. In React it is an async loop inside an effect with an `AbortController`, and the effect's cleanup aborts the stream and clears the timer.
- **The leave guard tries to save before it asks.** `useUnsavedChangesBlocker` takes an optional `beforeAsking` step that returns `leave`, `ask` or `stay`. The board flushes every draft: if all saves succeed it leaves without a dialog, if one fails it asks "Leave without saving?", and while a submit runs it stays. The lesson editor keeps the default, which always asks.
- **The board copies the session once.** `WritingBoardPage` loads the session with TanStack Query and mounts `<WritingBoard key={id} initial={session} />`. After that the board owns its copy in the reducer, because drafts and grades change it locally. The query is set to `staleTime: Infinity` so a background refetch cannot replace the board's copy mid-edit, and `refetchOnMount: 'always'` so each visit starts from the server.
- **Results poll with `refetchInterval`.** The results page has nothing to edit, so it keeps the session in the query cache and refetches every 5 s while an answer is grading. A grade override invalidates the query so the new score and grader name show.
- **The progress page comes with practice.** The core journey ends by checking mastery on `/progress`, so the student page is built here. The score trend stays hand-drawn SVG: points are computed during render from the daily scores, and a `<details>` table carries the same numbers for screen readers.
- **Dialog state lives in the parent.** The list page opens the start dialog from the header button and from the empty state. One `starting` flag in the page renders one dialog, so the header button can disappear without closing it.

## Concepts to explain

- **Effects synchronise with something outside React.** The stream, the poll timer and the `visibilitychange` listener are effects because they connect to the network and the browser. Saving a draft after typing is not an effect: it starts in the change handler, which is where the user's intent is known.
- **`useEffectEvent`.** The stream effect depends only on the session id and whether it should watch. The callback that stores a new session is wrapped in `useEffectEvent`, so it always uses the latest dispatch without restarting the stream. The same applies to the leave guard's `beforeAsking` step and the hidden-tab save.
- **Stale closures.** A function created during one render sees that render's values. The autosave queue reads from a ref and the effects read through `useEffectEvent`, so neither works with old data after an `await`.
- **Race conditions on unmount.** Every async path checks whether it was aborted or unmounted before it dispatches, and the stream uses an `AbortSignal`, so a late response cannot update a board that is already closed.
- **Keyboard and focus.** Choosing a question moves focus to its heading (`tabIndex={-1}`). The next Tab reaches the answer field, so the board works without a mouse.

## Questions

**Why a reducer and not a state library?**
The state belongs to one screen and disappears when the screen closes. A reducer keeps it local, typed and testable. A global store would add wiring without anything to share.

**Why not keep drafts in the TanStack Query cache?**
Drafts are local edits the server has not confirmed yet. The query cache holds server state. Mixing them would let a refetch overwrite what the user just typed. The board loads the session once, then applies its own changes and the server's replies.

**How do you test a server-sent event stream?**
MSW returns a `ReadableStream` with `text/event-stream` content. One test sends a grade event and expects the grade details to appear. Another makes the stream fail and advances fake timers by 5 s to prove the polling fallback ([`WritingBoard.test.tsx`](../../../tutor-react/src/features/practice/WritingBoard.test.tsx)).

**What happens if a save fails?**
The draft keeps its text and shows "Not saved." with Retry. The rail marks the question "Not saved". Leaving asks first, and Retry saves the latest text ([`WritingBoard.test.tsx`](../../../tutor-react/src/features/practice/WritingBoard.test.tsx) covers each step).
