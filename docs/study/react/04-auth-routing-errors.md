# React app: sign-in, routing, shell and error boundaries

[`tutor-react/src/auth/`](../../../tutor-react/src/auth/) handles signing in with Keycloak and holding the session. [`tutor-react/src/app/`](../../../tutor-react/src/app/) holds the route table, the shell and the error boundaries.

## What is in place

| React | File | Angular counterpart |
|---|---|---|
| OIDC client and return URL | [`sign-in.ts`](../../../tutor-react/src/auth/sign-in.ts) | `provideTutorAuth`, `AuthService.login` |
| Session check and current user | [`AuthProvider.tsx`](../../../tutor-react/src/auth/AuthProvider.tsx) | `AuthService.start`, `whenReady`, the session screen in `app.html` |
| `useSession()` | [`session-context.ts`](../../../tutor-react/src/auth/session-context.ts) | `inject(AuthService).user()` |
| Role guard | [`RequireRole.tsx`](../../../tutor-react/src/auth/RequireRole.tsx) | `roleGuard(...roles)` |
| Landing page | [`HomeRedirect.tsx`](../../../tutor-react/src/auth/HomeRedirect.tsx) | `homeRedirectGuard` |
| Route table and titles | [`routes.tsx`](../../../tutor-react/src/app/routes.tsx), [`page-title.ts`](../../../tutor-react/src/app/page-title.ts) | `app.routes.ts` with `title` |
| Shell | [`AppShell.tsx`](../../../tutor-react/src/app/AppShell.tsx) | `app.html` with `mat-sidenav` |
| Error boundaries | [`RouteError.tsx`](../../../tutor-react/src/app/RouteError.tsx), [`AppErrorBoundary.tsx`](../../../tutor-react/src/app/AppErrorBoundary.tsx) | Angular's `ErrorHandler` (logs only) |
| Settings | [`config/env.ts`](../../../tutor-react/src/config/env.ts), `tutor-react/.env` | `environments/environment.ts` |

## Decisions and trade-offs

- **oidc-client-ts with react-oidc-context.** oidc-client-ts is a certified OIDC client: code flow with PKCE, silent renew with the refresh token, and the user kept in `sessionStorage`, as Angular's `angular-auth-oidc-client` does. react-oidc-context only exposes its state to React. We create the `UserManager` ourselves so code outside React (the HTTP client's token provider and 401 handler) can use the same instance.
- **The session gate sits outside the router.** Angular renders the shell only when `auth.user()` is set; React does the same in `AuthProvider`, so no route renders before the user is known. Inside the gate, `useSession()` always returns a user and screens never check for `null`.
- **Guards are layout routes.** Angular runs a `canActivate` function before navigation. React Router renders `<RequireRole roles={…}>` as a parent route that returns `<Outlet />` or `<Navigate to="/forbidden" />`. Each page gets its role list in one table, so adding a page means adding one line.
- **Titles live in route `handle`.** `useMatches()` reads the deepest title for the breadcrumb, and the shell renders a React 19 `<title>` element, which React moves into `<head>`. Angular sets `document.title` from the route's `title`.
- **Lazy routes.** `lazy: () => import(...)` splits each page into its own chunk, like `loadComponent`. Pages that later stories build show a placeholder with the right title and roles, so the menu, guards and Cypress steps work from now on.
- **Two error boundaries.** Each route group has an `errorElement`, so a page that throws while rendering shows an error inside the shell and the menu stays usable. A class component around the providers catches the rest. React still needs a class component for this, because only classes have `getDerivedStateFromError` and `componentDidCatch`.
- **Signing out clears the query cache.** Otherwise data from the previous user could still be in memory for the next one on a shared computer.
- **Settings from Vite environment variables.** `readEnvironment` fails at start-up if a setting is missing, instead of failing later with a confusing Keycloak error. `.env` holds the local values; any deployment overrides them at build time.
- **The return URL is read during render and cleared in an effect.** `HomeRedirect` must stay pure: StrictMode renders components twice in development, so clearing `sessionStorage` while rendering would lose the URL on the second render.

## Concepts to explain

- **Context.** `SessionContext` passes the user to every screen without prop drilling. It suits values that change rarely (the user, the theme); data that changes often belongs in TanStack Query.
- **Provider order.** Theme → error boundary → query client → auth → confirm dialog → router. Auth needs the query client to load `/api/me`; the router's pages need the session and the dialog.
- **Effects that subscribe.** `AuthProvider` listens for `pageshow` and removes the listener in its cleanup. Pages restored from the back-forward cache after sign-out reload, so nothing protected shows (`sign-in.feature` checks this).
- **Code splitting.** Each `import()` becomes its own file that loads on first visit. The main bundle is still large (MUI, the router, the OIDC client), which E11-S13's bundle budget addresses.

## Questions

**How does a deep link survive sign-in?**
`AuthProvider` sees no session and calls `signIn(currentPath())`, which saves the path in `sessionStorage` under `tp.returnUrl` before redirecting to Keycloak. Keycloak returns to `/`, where `HomeRedirect` sends the user to the saved path if it is a safe same-site path, or to the role's first menu item otherwise ([`HomeRedirect.test.tsx`](../../../tutor-react/src/auth/HomeRedirect.test.tsx)).

**Why not check roles inside each page?**
A layout route checks once for a group of pages, before any of them renders, and the route table shows which role sees what. It also matches the API's rule that hidden pages are never shown to the wrong role.

**What does an error boundary not catch?**
Errors in event handlers, in async code and in effects that run later. Those become `ApiError`s from TanStack Query and show as an `ErrorBanner` in the page. Boundaries catch rendering errors, the kind that would otherwise leave a blank screen.

**How do the same Cypress steps test both apps?**
Steps select by role, accessible name or `data-testid` (`[aria-label="Main navigation"] a`, `[role="menuitem"]`), never by Angular or MUI tag names. See [`docs/04-test-strategy.md`](../../04-test-strategy.md).
