# React app: shared components and hooks

The parts every screen uses live in [`tutor-react/src/ui/`](../../../tutor-react/src/ui/) and [`tutor-react/src/hooks/`](../../../tutor-react/src/hooks/). They match `tutor-web/libs/ui` and the shared pieces of `features/` in behaviour, texts and accessible roles.

## What is in place

| React | File | Angular counterpart |
|---|---|---|
| `PageHeader` | [`PageHeader.tsx`](../../../tutor-react/src/ui/PageHeader.tsx) | `tp-page-header` (content projection with `[tpLeading]`) |
| `Loading` | [`Loading.tsx`](../../../tutor-react/src/ui/Loading.tsx) | `tp-loading` |
| `EmptyState` | [`EmptyState.tsx`](../../../tutor-react/src/ui/EmptyState.tsx) | `tp-empty-state` (`action` output) |
| `ErrorBanner` | [`ErrorBanner.tsx`](../../../tutor-react/src/ui/ErrorBanner.tsx) | `tp-error-banner` |
| `StatusChip` | [`StatusChip.tsx`](../../../tutor-react/src/ui/StatusChip.tsx) | `tp-status-chip` |
| `Pagination` | [`Pagination.tsx`](../../../tutor-react/src/ui/Pagination.tsx) | `features/shared/pagination.ts` |
| `ConfirmProvider` and `useConfirm` | [`ConfirmProvider.tsx`](../../../tutor-react/src/ui/ConfirmProvider.tsx), [`confirm-context.ts`](../../../tutor-react/src/ui/confirm-context.ts) | `confirmDestructiveAction(dialog, data)` |
| `Markdown` | [`Markdown.tsx`](../../../tutor-react/src/ui/Markdown.tsx), [`markdown.ts`](../../../tutor-react/src/ui/markdown.ts) | `features/lessons/markdown.ts` |
| `useUnsavedChangesBlocker` | [`use-unsaved-changes-blocker.ts`](../../../tutor-react/src/hooks/use-unsaved-changes-blocker.ts) | `canDeactivate` guards plus `(window:beforeunload)` |
| `usePagination` | [`use-pagination.ts`](../../../tutor-react/src/hooks/use-pagination.ts) | page number held in component state |
| `useDebouncedValue` | [`use-debounced-value.ts`](../../../tutor-react/src/hooks/use-debounced-value.ts) | `debounceTime` in RxJS |

## Decisions and trade-offs

- **Props and `children` instead of content projection.** Angular projects content into named slots (`<ng-content select="[tpLeading]">`). In React a slot is just a prop that holds JSX (`leading`), and the default slot is `children`. Callbacks (`onAction`, `onRetry`) replace `output()` events.
- **A promise-based confirm dialog.** `const ok = await confirm({...})` reads like `confirmDestructiveAction(...).subscribe(ok => …)`. A provider owns the one dialog and a context hands out `confirm`, so a screen doesn't keep `open` state for every dialog it might show. MUI's `Dialog` traps focus, closes on Escape and returns focus to the trigger, which [`ConfirmProvider.test.tsx`](../../../tutor-react/src/ui/ConfirmProvider.test.tsx) checks.
- **Context and the hook in a separate file.** Fast Refresh can only hot-swap files that export components, so `ConfirmContext` and `useConfirm` live in `confirm-context.ts`, and the `eslint-plugin-react-refresh` rule enforces this. The same rule moved `renderMarkdown` into `markdown.ts`.
- **One place renders HTML.** React escapes text by default; `dangerouslySetInnerHTML` turns that off. `Markdown` drops raw HTML blocks in `marked` (as Angular does) and then runs DOMPurify, which plays the role of Angular's `DomSanitizer`. A `no-restricted-syntax` lint rule fails the build if any other file uses `dangerouslySetInnerHTML`.
- **The page number lives in the URL.** `usePagination` reads and writes `?page=`, so reload, Back and a shared link keep the page, and other search params (filters) are left alone. Angular kept the page in component state.
- **Polling is not a custom hook.** TanStack Query's `refetchInterval` already polls, stops when the function returns `false`, and pauses in background tabs. A home-made `usePolling` would duplicate it.
- **React Compiler.** The build runs `babel-plugin-react-compiler`, which memoizes components and hooks automatically. Code therefore has no hand-written `useMemo`, `useCallback` or `memo` unless a Profiler measurement backs it. The compiler is skipped under Vitest: its cache checks show up as extra branches in coverage, and coverage should measure our code. The react-hooks lint rules check that code is compiler-safe.
- **`react-router` arrives a story early.** `useUnsavedChangesBlocker` needs `useBlocker`, and `usePagination` needs `useSearchParams`. Routes themselves come in E11-S5.

## Concepts to explain

- **Custom hooks.** A function starting with `use` that calls other hooks. It shares stateful logic, not state: each component calling `useDebouncedValue` gets its own timer.
- **Effects are for synchronising with something outside React.** The debounce timer, the `beforeunload` listener and the router blocker are outside systems, so they belong in effects with a cleanup. A value computed from props does not need an effect (React's "You might not need an effect").
- **`useEffectEvent`.** In `useUnsavedChangesBlocker`, the effect should run when the blocker becomes `blocked`, not whenever the dialog options or the blocker object change identity. `useEffectEvent` reads the latest values without making them dependencies, so a re-render while the dialog is open can't open a second one.
- **Controlled vs uncontrolled.** `ConfirmProvider` controls its `Dialog` (`open` comes from state). Form inputs in later stories are uncontrolled and registered with react-hook-form.
- **The compiler vs OnPush.** Angular's OnPush and signals skip work by tracking which inputs changed. React re-renders a component when its parent re-renders, and the compiler caches JSX and values whose inputs did not change, so the result is similar without hand-written memoization.

## Questions

**Why wrap the confirm dialog in a provider instead of rendering a `<Dialog>` in each page?**
Most pages need the same "are you sure?" dialog. One provider gives every page `await confirm(...)` with the same layout, button order and focus handling, and pages keep no dialog state. Feature dialogs with their own forms (request changes, override grade) are still ordinary components in their feature folders.

**How does the leave guard work on a reload or closed tab?**
The browser does not let a page show its own dialog then. Calling `preventDefault()` on `beforeunload` makes the browser show its built-in prompt. In-app navigation goes through React Router's `useBlocker`, which can show our dialog. See [`use-unsaved-changes-blocker.test.tsx`](../../../tutor-react/src/hooks/use-unsaved-changes-blocker.test.tsx).

**Is sanitising with DOMPurify enough if raw HTML is already dropped?**
Dropping raw HTML blocks removes `<script>` and inline tags, but Markdown can still produce links such as `[x](javascript:…)`. DOMPurify removes dangerous URLs and attributes from whatever `marked` outputs. [`Markdown.test.tsx`](../../../tutor-react/src/ui/Markdown.test.tsx) covers script tags, event handler attributes and `javascript:` links.
