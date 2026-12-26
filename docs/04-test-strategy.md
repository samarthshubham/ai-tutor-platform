# Test strategy

Automated verification and CI use the `fake-ai` profile (see [AI design](03-ai-design.md#4-fake-models)). The opt-in `eval` Maven profile and manual demos use the configured real provider.

## 1. Levels

| Level | What it proves | How | Naming |
|---|---|---|---|
| **unit** | One class's logic | JUnit Jupiter + Mockito, no Spring context | `<Class>Test` |
| **web slice** | Request mapping, validation, error bodies, role checks | `@WebMvcTest` with the security config and mocked services | `<Controller>Test` |
| **authorization matrix** | Every endpoint against all five roles and anonymous | Web slice with `AuthorizationMatrix`: supply a fresh request per caller, declare the expected status for each role and anonymous, and verify all rows together | `<Controller>AuthorizationTest` |
| **integration** | Repositories, Flyway, transactions, events, pgvector | `@SpringBootTest` + Testcontainers `pgvector/pgvector:pg16`, profiles `test,fake-ai` | `<Feature>IT` |
| **architecture** | Module boundaries and the Spring AI import rule | ArchUnit | `ModuleBoundaryTest` |
| **frontend unit** | Components, services, guards | Vitest + Angular Testing Library style queries | `*.spec.ts` |
| **e2e** | A flow through the real stack | Cypress + Cucumber against `dev.sh` with `fake-ai` | `*.feature`, tags below |
| **eval** | Quality of real model output | `./mvnw verify -Peval`, never in CI | `*Eval` |

Integration tests share one container through a base class `IntegrationTest` in `tutor-api/src/test/java/.../support/`. Tokens for tests come from `TestJwt` (builds a JWT with the realm role claim; no Keycloak in backend tests).

## 2. e2e tags

| Tag | Meaning |
|---|---|
| `@api` | Calls the API directly with a token |
| `@ui` | Drives the browser |
| `@journey` | Crosses roles end to end (roadmap §3) |
| `@smoke` | Main-path checks for the stack and app |
| `@area-*` | Selects browser scenarios for a feature area |

The CI workflow verifies that demo data can be seeded twice with no writes on the second pass. Scenarios create their own courses, titled with a run prefix (`e2e-<time>-<random>`), and delete what they created when they end (E9-S6). **Changed during build.** Pull requests that change only recognized feature folders select smoke checks and the affected browser scenarios. Shared stack or test code changes and pushes to `main` run the full suite, including both journeys. Docs-only changes skip the browser stack.

**Test data lifecycle (E9-S6).** The same cleanup serves the Angular and React runs, because both use the one Cypress suite in `tutor-web/apps/tutor-app-e2e`:

- **Record.** `trackTestData` in `libs/e2e-support` records every course and practice session a scenario creates, from the app's own requests and from API calls in steps. Each Cypress run keeps them in a ledger file named after its process id, in `<os temp>/tutor-e2e-runs/`, written after every step.
- **Delete.** After every scenario, passed or failed, a Node task deletes the run's resources as `admin1`: sessions first, then courses, which are archived before `DELETE /api/courses/{id}`. A `404` counts as already deleted. Work still running (`409`) is retried. Anything that keeps failing stays in the ledger. The task never fails the scenario, so a cleanup problem cannot hide the scenario's own result.
- **Recover.** When a run starts, it deletes what dead runs recorded: a ledger whose process is gone, after a crash or Ctrl+C. It also deletes prefixed courses more than 24 hours old that no live run owns, which covers ledgers that were lost. Resources owned by a live run are never touched, so two runs can share one stack.
- **Safety.** Cleanup refuses any stack that is not `localhost`. It deletes a course only when its title carries the run prefix, and a session only when a run recorded it, so seeded demo data is never deleted.

Angular and React cannot run against one stack at the same time, because the Keycloak client allows only port 4310.

The same features run against the Angular app and the React app (`FRONTEND=react ./dev.sh`), so step definitions select by role, accessible name or `data-testid`, never by a framework's tag or class names. In CI the e2e job runs the selected scenarios against `tutor-app`, then the same selection against a production build of `tutor-react` served on the same port. Changes in a `tutor-react/src/features/` folder select the same areas as the matching Angular folder.

## 3. Gates

| Gate | Rule |
|---|---|
| Backend coverage | JaCoCo line coverage at least 90%, enforced by `./mvnw verify`. Excluded: the application main class, `*.config.*` and generated code only |
| Frontend coverage | Vitest: at least 90% statements and lines, 80% branches, per project |
| Formatting | `./mvnw spotless:check`; `npx nx format:check` |
| Lint | `npx nx lint` with zero warnings |
| Build | `./mvnw verify`; `npx nx build tutor-app` |

Gates are never lowered and tests are never disabled to make a change pass.

## 4. What every story delivers

- Backend endpoint: unit tests for the service, a web slice test, a row per role in the authorization matrix, and an integration test for anything that touches the database or an event.
- AI flow: unit tests with `FakeChatModel` covering the valid path, invalid output and a timeout.
- Screen: Vitest specs for each component and service, with loading, empty and error states covered; one `@ui` scenario for the main path.
- Bug fix: a test that fails before the fix.

## 5. Running

```bash
(cd tutor-api && ./mvnw verify)                   # unit, slice, integration, architecture, coverage gate
(cd tutor-web && npx nx run-many -t lint test build)
(cd tutor-web && npx nx e2e tutor-app-e2e)        # needs ./dev.sh running on fake-ai (AI_PROFILE=fake-ai when Ollama is up)
```
