# React study guide

These notes explain how the React app in [`tutor-react/`](../../../tutor-react/) is built, one feature at a time, with the Angular version alongside. Read [09-react-frontend.md](../../09-react-frontend.md) first for the architecture and the decisions. This page maps each React topic to the note and the code that shows it, then lists the pitfalls met while building it, and common questions.

## Notes in build order

| Note | What it covers |
|---|---|
| [01 Project setup](01-project-setup.md) | Vite, TypeScript settings, folder layout, MUI theme, tests and CI |
| [02 Data fetching](02-data-fetching.md) | `fetch` wrapper, `ApiError`, SSE parser, TanStack Query and query keys |
| [03 Components and hooks](03-components-and-hooks.md) | Shared UI kit, Markdown sanitising, promise-based confirm, custom hooks |
| [04 Auth, routing and errors](04-auth-routing-errors.md) | OIDC sign-in, providers, role routes, error boundaries |
| [05 Forms and mutations](05-forms-and-mutations.md) | react-hook-form with zod, mutations and invalidation, leave guards |
| [06 Arrays, polling and URL state](06-arrays-polling-url-state.md) | `useFieldArray`, keyboard shortcuts, job polling |
| [07 Effects, reducers and streams](07-effects-reducers-streams.md) | Writing board reducer, debounced autosave, SSE with polling fallback |
| [08 Streaming chat](08-streaming-chat.md) | Streaming replies, Stop with `AbortController`, live regions |
| [09 Rendering and memo](09-rendering-and-memo.md) | Lists and keys, derived state, what the React Compiler memoizes |
| [10 Shared server state](10-shared-server-state.md) | One query cache shared by the bell and the page |
| [11 URL state](11-url-state.md) | Filters in search params, drafts, paged tables |
| [12 Performance](12-performance.md) | Code splitting, the bundle budget, profiling |

## Topics

| Topic | Where to read | Code to look at |
|---|---|---|
| Hooks | [03](03-components-and-hooks.md), [07](07-effects-reducers-streams.md) | [`use-draft-autosave.ts`](../../../tutor-react/src/features/practice/use-draft-autosave.ts), [`use-pagination.ts`](../../../tutor-react/src/hooks/use-pagination.ts) |
| Lifecycle and effects | [07](07-effects-reducers-streams.md), [08](08-streaming-chat.md) | [`use-grade-updates.ts`](../../../tutor-react/src/features/practice/use-grade-updates.ts), [`ChatThread.tsx`](../../../tutor-react/src/features/chat/ChatThread.tsx) |
| Rendering | [09](09-rendering-and-memo.md) | [`ClassTables.tsx`](../../../tutor-react/src/features/progress/ClassTables.tsx), [`ScoreTrend.tsx`](../../../tutor-react/src/features/progress/ScoreTrend.tsx) |
| State | [07](07-effects-reducers-streams.md), [10](10-shared-server-state.md), [11](11-url-state.md) | [`board-reducer.ts`](../../../tutor-react/src/features/practice/board-reducer.ts), [`NotificationBell.tsx`](../../../tutor-react/src/features/notifications/NotificationBell.tsx), [`AdminUsersPage.tsx`](../../../tutor-react/src/features/admin-users/AdminUsersPage.tsx) |
| Composition | [03](03-components-and-hooks.md), [04](04-auth-routing-errors.md) | [`ConfirmProvider.tsx`](../../../tutor-react/src/ui/ConfirmProvider.tsx), [`RequireRole.tsx`](../../../tutor-react/src/auth/RequireRole.tsx), [`main.tsx`](../../../tutor-react/src/main.tsx) |
| Forms | [05](05-forms-and-mutations.md), [06](06-arrays-polling-url-state.md) | [`LessonEditorPage.tsx`](../../../tutor-react/src/features/lessons/LessonEditorPage.tsx), [`QuestionDialog.tsx`](../../../tutor-react/src/features/questions/QuestionDialog.tsx) |
| Performance | [09](09-rendering-and-memo.md), [12](12-performance.md) | [`initial-bundle-budget.ts`](../../../tutor-react/build/initial-bundle-budget.ts) |
| Lazy loading | [04](04-auth-routing-errors.md), [12](12-performance.md) | [`routes.tsx`](../../../tutor-react/src/app/routes.tsx), [`ConfirmProvider.tsx`](../../../tutor-react/src/ui/ConfirmProvider.tsx) |
| Error boundaries | [04](04-auth-routing-errors.md) | [`AppErrorBoundary.tsx`](../../../tutor-react/src/app/AppErrorBoundary.tsx), [`RouteError.tsx`](../../../tutor-react/src/app/RouteError.tsx) |
| Testing | [01](01-project-setup.md), [02](02-data-fetching.md) | [`server.ts`](../../../tutor-react/src/test/server.ts), [`session.tsx`](../../../tutor-react/src/test/session.tsx) |

## Pitfalls met while building it

- **A polling fallback that kept polling after unmount.** The first fetch was still pending when the component unmounted, and its `then` started the polling loop anyway. The fix checks `signal.aborted` before polling ([`use-grade-updates.ts`](../../../tutor-react/src/features/practice/use-grade-updates.ts)).
- **Refreshing a list by key prefix also refreshed the open thread.** Invalidating `['chat', 'conversations']` refetched the open conversation's history too, and the finished reply showed twice. The fix uses `exact: true` ([`ChatPage.tsx`](../../../tutor-react/src/features/chat/ChatPage.tsx)).
- **Cleanup that forgot the parent.** Aborting a stream on unmount skipped the code that told the page streaming had ended, so a Delete button stayed disabled. The cleanup now reports it through an effect event ([`ChatThread.tsx`](../../../tutor-react/src/features/chat/ChatThread.tsx)).
- **A draft seeded only on mount.** The search box kept its text after Back changed the URL. The page now resets the draft during render when the URL value changes from outside ([`AdminUsersPage.tsx`](../../../tutor-react/src/features/admin-users/AdminUsersPage.tsx)).
- **Setting state in an effect.** The React lint rules reject `setState` called straight from an effect, because it causes an extra render. A debounce moved into the change handler instead ([`AdminUsersPage.tsx`](../../../tutor-react/src/features/admin-users/AdminUsersPage.tsx)).
- **Opening a dialog from a button that unmounts.** The practice list's header button disappeared while the list loaded, taking its dialog with it. The dialog's open state moved up to the page ([`PracticeListPage.tsx`](../../../tutor-react/src/features/practice/PracticeListPage.tsx)).
- **A lazy chunk that fails to load.** A `React.lazy` component throws if its file cannot be fetched, for example after a redeploy. The confirm dialog sits above the router, so a local error boundary declines the confirm instead of letting the app-level boundary take over ([`ConfirmProvider.tsx`](../../../tutor-react/src/ui/ConfirmProvider.tsx)).
- **Strict optional types.** With `exactOptionalPropertyTypes`, an optional field cannot be set to `undefined` unless its type says `| undefined` ([`chat-turns.ts`](../../../tutor-react/src/features/chat/chat-turns.ts)).
- **MUI select labels.** A select's label is a `div` that only gets an id when the field has an `id`. Selects always get one, so tests and Cypress can find them by label ([`StartPracticeDialog.tsx`](../../../tutor-react/src/features/practice/StartPracticeDialog.tsx)).
- **Fast Refresh and shared constants.** A file that exports components must not export constants too. Shared styles and constants live in `.ts` files such as [`practice-styles.ts`](../../../tutor-react/src/features/practice/practice-styles.ts).

## Questions

**Why TanStack Query and not Redux or context?**
Almost all state comes from the server. A query cache gives caching, retries, loading and error states, and invalidation without writing a store ([`query-client.ts`](../../../tutor-react/src/api/query-client.ts)).

**How do you stop a request when a component goes away?**
Pass an `AbortSignal` to `fetch`. TanStack Query does this for queries. Streams keep their own `AbortController` in a ref and abort it in the effect cleanup ([`ChatThread.tsx`](../../../tutor-react/src/features/chat/ChatThread.tsx)).

**Where does an effect belong, and where an event handler?**
Work caused by a user action goes in the handler, such as starting a chat reply or debouncing a search. Effects are for keeping something in step with what is rendered, such as a stream for the open session ([`use-grade-updates.ts`](../../../tutor-react/src/features/practice/use-grade-updates.ts)).

**How is markdown from teachers or the model made safe?**
Raw HTML is disabled in `marked`, the output goes through DOMPurify, and a lint rule allows `dangerouslySetInnerHTML` only in the one Markdown component ([`markdown.ts`](../../../tutor-react/src/ui/markdown.ts)).

**How does an error in one page not take down the app?**
Each route has a `RouteError` element, and the whole app sits inside a class-based error boundary that shows the same message, with a Retry that reloads the page ([`AppErrorBoundary.tsx`](../../../tutor-react/src/app/AppErrorBoundary.tsx)).

**How can one Cypress suite test two frameworks?**
The steps find elements by role, accessible name or `data-testid`. Both apps render the same labels and ARIA roles, and they serve on the same port ([`fields.ts`](../../../tutor-web/apps/tutor-app-e2e/src/step-definitions/fields.ts)).

**When would you write `useMemo` or `memo` by hand?**
When the Profiler shows a slow commit that the React Compiler does not already avoid. The writing board's rail re-renders on each keystroke in about 3 ms in dev, which was not worth it ([12-performance.md](12-performance.md)).
