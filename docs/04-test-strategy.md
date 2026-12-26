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

The CI workflow verifies that demo data can be seeded twice with no writes on the second pass. The cross-role journeys create their own courses with a unique prefix, and the cleanup helper archives the courses and lessons. **Changed during build.** Pull requests that change only recognized feature folders select smoke checks and the affected browser scenarios. Shared stack or test code changes and pushes to `main` run the full suite, including both journeys. Docs-only changes skip the browser stack.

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
