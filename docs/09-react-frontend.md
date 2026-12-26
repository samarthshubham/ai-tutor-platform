# React frontend

`tutor-react/` is a second frontend for the same `tutor-api`, built with React 19, TypeScript, Vite, MUI, TanStack Query and React Router. It has the same routes, roles, labels and behaviour as the Angular app in `tutor-web/`, and the same Cypress suite runs against both. It exists to compare the two frameworks on a real product, so this document explains each choice next to its Angular counterpart. The study guide in [study/react/](study/react/README.md) goes deeper, with questions and answers tied to code.

## Running it

- `FRONTEND=react ./dev.sh` starts the stack with the React app. Without `FRONTEND`, `./dev.sh` asks, and Angular is the default when there is no terminal.
- Both apps serve on **port 4310**, one at a time, so the Keycloak client (`tutor-web`, redirect URIs on :4310), the `/api` and `/actuator` proxy and the Cypress `baseUrl` need no change.
- In `tutor-react/`: `npm run dev`, then `npm run lint && npm run format:check && npm test && npm run build`.

## Architecture

```
tutor-react/src/
  main.tsx      providers: Theme → error boundary → QueryClient → Auth → Confirm → Router
  app/          route table, lazy app shell, navigation per role, error boundaries, page titles
  auth/         OIDC sign-in (oidc-client-ts), session check, /api/me, RequireRole, HomeRedirect
  api/          fetch wrapper, ApiError, SSE parser, typed models, one client per domain, query keys
  ui/           theme, PageHeader, Loading, EmptyState, ErrorBanner, StatusChip, Pagination, Markdown, ConfirmProvider
  hooks/        usePagination, useUnsavedChangesBlocker
  features/     one folder per Angular feature (courses, lessons, questions, practice, chat, …)
  test/         MSW server, fixtures, render helpers with session and router
build/          Vite plugin that checks the initial JavaScript budget
```

A request goes from a component to a TanStack Query hook, then to a domain client in `src/api` such as [`courseApi`](../tutor-react/src/api/course-api.ts), then to [`http.ts`](../tutor-react/src/api/http.ts):
- `http.ts` adds the bearer token and turns error bodies into [`ApiError`](../tutor-react/src/api/errors.ts).
- A `401` sends the user to sign in.
- Streams (grading updates and tutor chat) go through the async-iterator SSE parser in [`sse.ts`](../tutor-react/src/api/sse.ts).

The provider order in [`main.tsx`](../tutor-react/src/main.tsx) matters:
- **Theme** wraps everything, so error screens are styled.
- **Error boundary** catches render crashes, even those in providers.
- **Query client** comes before **Auth**, because the session check loads `/api/me` through a query.
- **Confirm** sits inside **Auth**, so every page can call `useConfirm`.

## Rules

- Components never call `fetch`. Only `src/api` does, and models mirror [02-api-design.md](02-api-design.md), including nullable fields.
- Server data lives in TanStack Query, keyed by [`queryKeys`](../tutor-react/src/api/query-keys.ts). Local UI state lives in `useState` or `useReducer`. There is no global store.
- Every data page has loading, empty and error states from `src/ui`.
- Markdown and model output render only through [`Markdown`](../tutor-react/src/ui/Markdown.tsx) (marked with raw HTML off, then DOMPurify). An ESLint rule forbids `dangerouslySetInnerHTML` everywhere else ([`eslint.config.js`](../tutor-react/eslint.config.js)).
- Effects clean up what they start: `AbortController` for fetches and streams, `clearTimeout` and `clearInterval` for timers.
- Visible labels, roles and `data-testid`s match Angular, so the shared Cypress steps select by role, accessible name or test id, never by framework markup.
- Filters a user would want to share or come back to live in the URL search params.
- Student and parent screens never render reference answers or rubrics. The API leaves them out, and the screens add no placeholders.
- TypeScript is strict, with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. ESLint runs with `--max-warnings=0`. Coverage is at least 90% of lines and 80% of branches.

## Decisions and trade-offs

| Decision | Choice | Trade-off | Code |
|---|---|---|---|
| Build tool | Vite, own `package.json` beside `tutor-web/` | Angular's Nx graph and `node_modules` stay untouched; the two apps share no code, so models are kept in step by hand | [`vite.config.ts`](../tutor-react/vite.config.ts) |
| Server state | TanStack Query instead of per-component fetching | Caching, retries and invalidation for free; cache keys must be designed with care (prefix invalidation) | [`query-client.ts`](../tutor-react/src/api/query-client.ts) |
| Client state | `useState`, `useReducer`, context for session and confirm | No Redux: almost all state is server state; a reducer only where transitions are many (writing board) | [`board-reducer.ts`](../tutor-react/src/features/practice/board-reducer.ts) |
| Auth | `oidc-client-ts` with `react-oidc-context`, the same Keycloak client as Angular | A certified library for PKCE and refresh; 65 KiB of the first download | [`AuthProvider.tsx`](../tutor-react/src/auth/AuthProvider.tsx) |
| Components | MUI with a theme built from the design tokens | Closest to Angular Material in look and accessibility; MUI's quirks (select labels, two textareas) shape some tests | [`theme.ts`](../tutor-react/src/ui/theme.ts) |
| Forms | react-hook-form with zod schemas | Typed values and validation in one schema; `useFieldArray` for rubric rows | [`question-schema.ts`](../tutor-react/src/features/questions/question-schema.ts) |
| Routing | React Router with a lazy route per page and a lazy shell | Small first download; a page chunk loads on first visit | [`routes.tsx`](../tutor-react/src/app/routes.tsx) |
| Role checks | `RequireRole` layout route | Same rule as Angular's `roleGuard`; wrong roles go to `/forbidden` | [`RequireRole.tsx`](../tutor-react/src/auth/RequireRole.tsx) |
| Leaving with unsaved work | `useBlocker` plus `beforeunload`, through `useConfirm` | Same as `canDeactivate`; the writing board first tries to save, then asks | [`use-unsaved-changes-blocker.ts`](../tutor-react/src/hooks/use-unsaved-changes-blocker.ts) |
| Live grading | SSE first, then 5-second polling if the stream fails | Works behind proxies that drop streams; the poll stops once grades arrive | [`use-grade-updates.ts`](../tutor-react/src/features/practice/use-grade-updates.ts) |
| Chat streaming | Async iterator started in the send handler, one `AbortController` per reply | No effect decides when to fetch; Stop and unmount abort cleanly | [`ChatThread.tsx`](../tutor-react/src/features/chat/ChatThread.tsx) |
| Shared server state | One query cache for the bell and the notifications page | No event bus; invalidating `['notifications']` updates both | [`use-open-notification.ts`](../tutor-react/src/features/notifications/use-open-notification.ts) |
| URL state | Filters read from `useSearchParams` on each render | Reload and Back restore the view; drafts reset when the URL changes from outside | [`AdminUsersPage.tsx`](../tutor-react/src/features/admin-users/AdminUsersPage.tsx) |
| Memoization | The React Compiler, no hand-written `memo` | Less code; profiling found no commit worth a manual memo | [12-performance.md](study/react/12-performance.md) |
| Bundle budget | Warn above 500 kB, fail above 1 MB of initial JavaScript, like Angular | React is at about 582 kB, mostly react-dom, react-router, MUI and the OIDC client | [`initial-bundle-budget.ts`](../tutor-react/build/initial-bundle-budget.ts) |
| Tests | Vitest, React Testing Library, MSW at the network layer; Cypress shared with Angular | Tests use roles and labels like users do; MSW keeps the real fetch code under test | [`server.ts`](../tutor-react/src/test/server.ts) |

## Angular to React

| Angular | React |
|---|---|
| `app.routes.ts`, `loadComponent` | [`routes.tsx`](../tutor-react/src/app/routes.tsx), route `lazy` |
| `roleGuard`, `homeRedirectGuard` | [`RequireRole`](../tutor-react/src/auth/RequireRole.tsx), [`HomeRedirect`](../tutor-react/src/auth/HomeRedirect.tsx) |
| `canDeactivate` | [`useUnsavedChangesBlocker`](../tutor-react/src/hooks/use-unsaved-changes-blocker.ts) |
| `AuthService` with signals | [`AuthProvider`](../tutor-react/src/auth/AuthProvider.tsx) and [`useSession`](../tutor-react/src/auth/session-context.ts) |
| HTTP interceptors | [`http.ts`](../tutor-react/src/api/http.ts) |
| `*Api` services and `HttpClient` | domain clients in [`src/api`](../tutor-react/src/api/) with `useQuery` and `useMutation` |
| `SseClient` Observable | [`streamSse`](../tutor-react/src/api/sse.ts) async iterator |
| `signal`, `computed` | `useState`, values computed in render |
| `effect`, `DestroyRef` | `useEffect` with a cleanup function, `useEffectEvent` |
| inputs and outputs | props and callback props |
| `MatDialog.open()` | a controlled MUI `Dialog`; [`useConfirm`](../tutor-react/src/ui/confirm-context.ts) returns a promise |
| reactive forms | react-hook-form with zod |
| `libs/ui` | [`src/ui`](../tutor-react/src/ui/) with the same component names |
| `DomSanitizer` | DOMPurify in [`markdown.ts`](../tutor-react/src/ui/markdown.ts) |
| OnPush and zoneless change detection | React's render model with the React Compiler |
| Angular CLI `budgets` | [`initial-bundle-budget.ts`](../tutor-react/build/initial-bundle-budget.ts) |
