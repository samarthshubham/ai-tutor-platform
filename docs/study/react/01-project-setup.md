# React app: project setup

The React app lives in [`tutor-react/`](../../../tutor-react/). It is a second frontend for the same API and Keycloak client as the Angular app in [`tutor-web/`](../../../tutor-web/). Both serve on port 4310, one at a time, so the Keycloak redirect URIs, the `/api` proxy and the Cypress suite work for either app unchanged.

## What is in place

| Part | File | Angular counterpart |
|---|---|---|
| Build and dev server | [`vite.config.ts`](../../../tutor-react/vite.config.ts) | `apps/tutor-app/project.json` (`@angular/build`) and `proxy.conf.json` |
| Entry point | [`src/main.tsx`](../../../tutor-react/src/main.tsx) | `main.ts` and `app.config.ts` |
| Theme | [`src/ui/theme.ts`](../../../tutor-react/src/ui/theme.ts) | `styles.scss` (`mat.theme`, overrides) |
| Unit test setup | [`src/test/setup.ts`](../../../tutor-react/src/test/setup.ts) | `@angular/build:unit-test` with Vitest |
| Lint | [`eslint.config.js`](../../../tutor-react/eslint.config.js) | `eslint.config.mjs` with angular-eslint |

## Decisions and trade-offs

- **A standalone folder, not an Nx app.** `tutor-react/` has its own `package.json` and lock file. Adding React to the Nx workspace would share tooling but put React packages into the Angular app's dependency tree and CI cache. The cost is a second `npm ci` and a second CI job.
- **Vite.** It is the default React build tool: native ES modules in development, Rollup-compatible production builds and first-class Vitest support. Angular's builder also uses esbuild and Vite underneath, so the mental model carries over.
- **MUI with a theme from the design tokens.** It gives Material components with accessible dialogs, menus and focus handling, so the screens can match Angular Material without hand-building them. The theme uses CSS variables with `colorSchemeSelector: 'media'`, so light and dark follow the operating system like Angular's `color-scheme: light dark`.
- **ESLint 9.** `eslint-plugin-jsx-a11y` does not support ESLint 10 yet, and accessibility lint rules matter more than the newest linter.
- **TypeScript strictness.** `strict`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` catch the `undefined` cases that API models with nullable fields produce.
- **MSW from the start.** Tests fail on any request without a handler (`onUnhandledFrame: 'error'`), so later stories cannot hit a real network by accident.

## Concepts to explain

- **JSX** compiles to `jsx()` calls (the automatic runtime, `"jsx": "react-jsx"`). Angular templates compile to instructions at build time too; both are declarative views over state.
- **`StrictMode`** renders components twice and runs effects twice in development to expose impure renders and missing cleanups. It has no effect in production builds. Angular has no direct equivalent; the closest is development-mode change detection checks.
- **Function components** are plain functions of props. There is no class, decorator or module: [`ForbiddenPage`](../../../tutor-react/src/features/forbidden/ForbiddenPage.tsx) is a function that returns markup.
- **Providers at the root** (`ThemeProvider`, later the query client and auth) play the role of Angular's `ApplicationConfig.providers`, but through React context instead of dependency injection.

## Questions

**Why does the React app share port 4310 with Angular?**
The Keycloak client `tutor-web` only allows redirects to `http://localhost:4310`. Using the same port means no realm change, no CORS and the same Cypress base URL. The trade-off is that only one frontend runs at a time.

**Why is `theme.spacing(4)` not `16px`?**
With CSS variables enabled, MUI returns `calc(4 * var(--mui-spacing, 4px))` so the value can change per color scheme at runtime without re-rendering. [`theme.test.ts`](../../../tutor-react/src/ui/theme.test.ts) checks that string.

**What does `StrictMode` catch here?**
Nothing yet, because the placeholder has no effects. From the sign-in story on, it is what makes a missing effect cleanup, such as an unclosed stream, show up as duplicated work in development.
