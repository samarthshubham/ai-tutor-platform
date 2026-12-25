# React app: question bank, form arrays, polling and URL state

[`tutor-react/src/features/questions/`](../../../tutor-react/src/features/questions/) holds the question bank, the question card and the question dialog. [`question-generate/`](../../../tutor-react/src/features/question-generate/) holds the page that asks the model for questions and follows the job.

## What is in place

| React | File | Angular counterpart |
|---|---|---|
| Question bank with filters | [`QuestionBankPage.tsx`](../../../tutor-react/src/features/questions/QuestionBankPage.tsx) | `question-bank.ts` |
| Card, review actions, shortcuts | [`QuestionCard.tsx`](../../../tutor-react/src/features/questions/QuestionCard.tsx) | `question-card.ts` |
| Create and edit dialog | [`QuestionDialog.tsx`](../../../tutor-react/src/features/questions/QuestionDialog.tsx), [`question-schema.ts`](../../../tutor-react/src/features/questions/question-schema.ts) | `question-dialog.ts` with a `FormArray` |
| Cache update after a review | [`use-question-saved.ts`](../../../tutor-react/src/features/questions/use-question-saved.ts) | `QuestionBank.changed` updating the resource |
| Generate page and job steps | [`QuestionGeneratePage.tsx`](../../../tutor-react/src/features/question-generate/QuestionGeneratePage.tsx), [`GenerationSteps.tsx`](../../../tutor-react/src/features/question-generate/GenerationSteps.tsx) | `question-generate.ts`, `job-polling.ts` |

## Decisions and trade-offs

- **Filters live in the URL.** Course, topic, status, type, source and page are search params, read on every render. A reload, the back button or a shared link opens the same list. Angular keeps them in a signal, so a reload loses them. Changing a filter removes `page`, and changing the course also removes `topic`, in the same `setSearchParams` call.
- **Cross-field rules in one Zod schema.** A multiple-choice question needs four distinct options and a correct one. A written question needs a reference answer and a valid rubric. `superRefine` checks the rules for the chosen type only and puts each message on the field it belongs to. Angular spreads the same rules between validators and the `save()` method.
- **`useFieldArray` for rubric rows.** It gives each row a stable `id` to use as the React `key`, plus `append` and `remove`. The limit of one to six rows is enforced by disabling the buttons. The total marks are computed from `useWatch` on every render instead of being stored, so the total cannot drift from the rows.
- **Server field errors next to the fields.** A 400 response with `fields` shows each message under its input. Any other error shows a banner with Retry. Editing the form clears the old server error.
- **Reviews update the cache, then refetch.** `useQuestionSaved` writes the returned question into every cached page under `['questions']`, so the card changes at once, then invalidates the prefix so the status counts and filtered lists refetch. The bank, the counts and the generate page's results all share that prefix, so one call covers them all.
- **Polling with `refetchInterval`.** The job query refetches every 2 seconds while the job is pending or running, and stops after 3 minutes. Then "Check job status" refetches by hand. When the page closes, the query has no observer and polling stops. This replaces Angular's `timer`/`takeWhile`/`takeUntil` pipeline. `staleTime` equal to the interval stops an extra fetch right after `setQueryData` seeds the started job.
- **The dialog mounts only while open.** `{editing && <QuestionDialog … />}` gives every open a fresh form with `defaultValues` from the question. There is no reset effect to keep in sync.

## Concepts to explain

- **Keyboard shortcuts on a focused element.** The card has `tabIndex={0}` and `aria-keyshortcuts="A R"` only while it can be reviewed. `onKeyDown` acts only when `event.target === event.currentTarget`, so typing "a" in the reject form, or in the dialog (whose events bubble through the portal), does not approve the question. Modifier keys and key repeat are ignored.
- **Focus management.** Opening the reject form moves focus to the reason field in an effect that runs after the form renders. This is the React form of Angular's `afterNextRender`.
- **Derived state.** Status counts, writable courses, topics for the chosen course and the "indexed" check are all computed during render from query data. None of them is copied into `useState`.
- **Combining parallel queries.** `useQueries` with `combine` turns the four status-count requests into one array, or `null` until all have loaded.

## Questions

**Why not keep filters in component state?**
Because the URL is the state users can share and restore. `useSearchParams` makes the URL the single source of truth, and React Router re-renders the page when it changes ([`QuestionBankPage.test.tsx`](../../../tutor-react/src/features/questions/QuestionBankPage.test.tsx) checks the URL after each filter change).

**How do you test polling without waiting?**
With Vitest fake timers that still advance on their own (`shouldAdvanceTime`), so MSW and user events work. `vi.advanceTimersByTimeAsync` jumps 2 seconds per poll and 3 minutes to the time limit ([`QuestionGeneratePage.test.tsx`](../../../tutor-react/src/features/question-generate/QuestionGeneratePage.test.tsx)).

**Why `superRefine` and not one schema per question type?**
The form switches type while the user edits, and the fields of both types stay in the form. One schema with type-aware checks validates only what will be sent. A discriminated union would need the form's shape to change with the type.
