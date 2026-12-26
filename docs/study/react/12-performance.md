# React app: bundle size, code splitting and profiling

This note covers how the React app keeps its first download small, how the build checks it, and what profiling showed on the two busiest screens.

## What is in place

| Concern | File | Angular counterpart |
|---|---|---|
| A lazy route per page, plus a lazy app shell | [`routes.tsx`](../../../tutor-react/src/app/routes.tsx) | `loadComponent` in `app.routes.ts` |
| Confirm dialog loaded on first use | [`ConfirmProvider.tsx`](../../../tutor-react/src/ui/ConfirmProvider.tsx), [`ConfirmDialog.tsx`](../../../tutor-react/src/ui/ConfirmDialog.tsx) | `MatDialog.open` with an eagerly imported component |
| Initial JavaScript budget, checked in the build | [`initial-bundle-budget.ts`](../../../tutor-react/build/initial-bundle-budget.ts), [`vite.config.ts`](../../../tutor-react/vite.config.ts) | `budgets` in `project.json` |

## Decisions and trade-offs

- **Every page is its own chunk.** Each route has a `lazy` loader, so opening `/courses` downloads only the courses code. Vite puts code that several pages share, like MUI's dialog or text field, into shared chunks that load with the first page that needs them.
- **The shell loads after the session check.** The first thing a visitor sees is "Checking your session…" or a sign-in redirect, and neither needs the side menu, the top bar or the bell. Making the layout route lazy took 50 kB out of the first download. The browser fetches the shell while the session check runs.
- **The confirm dialog loads the first time it opens.** `ConfirmProvider` stays at the root, because every page calls `useConfirm`, but it renders the dialog through `React.lazy` only after the first `confirm()`. That took another 25 kB out of the first download. The cost is a tiny chunk fetched on the first delete of a visit. If that chunk cannot load, a local error boundary declines the confirm and the page stays up.
- **What is left is mostly fixed cost.** In the entry chunk, by minified size: react-dom about 201 KiB, react-router 95 KiB, MUI components 71 KiB, oidc-client-ts 65 KiB, MUI's style engine 33 KiB and TanStack Query 31 KiB. Pushing sign-in or the first screen out of the entry would only add a second round trip before anything shows.
- **The build fails above the budget.** A small Vite plugin adds up the entry chunk and every chunk it imports statically, which is what the browser must download before the app starts. It fails the build when the total is over the limit. Lazy chunks don't count. Angular's CLI does the same with its `initial` budget.
- **No hand-written memoization.** The React Compiler is on. Profiling found no commit slow enough to justify `memo`, `useMemo` or `useCallback` (see below), so none were added.

## Profiling

Method: a `<Profiler>` was wrapped temporarily around each screen and parts of it in the dev server, with the compiler on. Cypress then drove the screen, and the `onRender` timings were summed. Dev builds run several times slower than production, so the numbers are upper bounds.

| Interaction | Commits | Average | Slowest |
|---|---|---|---|
| Writing board: type 51 characters (with autosave) | 57 | 17.8 ms | 24.4 ms |
| …the question rail inside it | 54 | 3.1 ms | 5.0 ms |
| …the active question panel inside it | 57 | 7.6 ms | 11.2 ms |
| Question bank: Tab through 10 controls | 10 | 0.9 ms | 1.4 ms |
| Question bank: change the status filter | 3 | 63 ms | 160 ms |

What it shows:
- **On the writing board,** each keystroke re-renders the rail, because the rail shows each question's draft status and the drafts object changes. A memoized rail item would save about 3 ms in dev, well under a millisecond in production, so it was not worth the code.
- **Most of the panel's time is the text field itself.**
- **The filter change is slow because it mounts a new list of cards.** Memoization cannot help with new data.

## Concepts to explain

- **Initial vs lazy JavaScript.** Initial is what must load before the first render. Lazy chunks load when a route or component needs them. Budgets apply to the initial part.
- **Measure before memoizing.** `memo` has a cost too: comparing props on every render and code that is harder to read. The Profiler's `actualDuration` shows whether a subtree is worth skipping.
- **What the compiler changes.** With the React Compiler, components and values are already cached when their inputs are unchanged. Manual memoization is left for cases the compiler cannot see, which profiling would reveal.

## Questions

**Why not split vendor libraries into separate files?**
Splitting React or MUI into more files does not shrink what must download before the first render; it only moves bytes between files. Lazy routes and lazy components do shrink it.

**How do you check that a route has its own chunk?**
The build output lists a chunk per page (for example `CourseDetailPage-*.js`), and the budget plugin counts only the entry and its static imports. A page imported statically by mistake would show up as a jump in the initial size.

**Why does the confirm test now wait for the dialog?**
The dialog is loaded on first use, so it appears after its chunk resolves ([`ConfirmProvider.test.tsx`](../../../tutor-react/src/ui/ConfirmProvider.test.tsx)).
