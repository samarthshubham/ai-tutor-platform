# Architecture

AI Tutor Platform is a practice platform for schools and tutors. Teachers publish lessons; the platform turns them into practice questions, grades written answers, adapts the next practice set to each student's weak topics, and gives students a tutor chat grounded in their course content.

## System

![System context for the local tutor stack](diagrams/system-context.png)

Docker Compose exposes Keycloak 26, PostgreSQL 16 with pgvector, Mailpit, Prometheus and Grafana on loopback. The web app and API run as host processes. The API uses port 9190, and the model provider is selected by profile. The web app is either the Angular app (`tutor-web/`) or the React app (`tutor-react/`). Both serve on 4310, one at a time, so they share the Keycloak client, the `/api` proxy and the Cypress suite ([09-react-frontend.md](09-react-frontend.md)). The same PostgreSQL server hosts separate `tutor` and `keycloak` databases.

## Local configuration

| Setting | Default or source |
|---|---|
| `server.port` | 9190 in the API’s `application.yml` |
| `tutor.security.issuer-uri` | `http://localhost:8180/realms/tutor`. The Angular environment uses the same authority with client `tutor-web` and scopes `openid profile email`. |
| `tutor.security.allowed-origins` | `http://localhost:4310` |
| `TUTOR_WEB_BASE_URL` | `http://localhost:4310`. The API uses it for links in notification email. |
| `TUTOR_DB_PASSWORD`, `KEYCLOAK_DB_PASSWORD` | Local database defaults in [Compose](../infra/docker-compose.yml). The stack reads overrides from `infra/.env` if present. |
| `KEYCLOAK_ADMIN_USER`, `KEYCLOAK_ADMIN_PASSWORD`, `GRAFANA_ADMIN_USER`, `GRAFANA_ADMIN_PASSWORD` | Local console login defaults in [infra](../infra/README.md). The demo realm has its own accounts. |
| `spring.mail.host`, `spring.mail.port` | The `dev` profile sends SMTP to Mailpit at `localhost:1125`. |
| `API_WAIT_SECONDS`, `WEB_WAIT_SECONDS` | 300 seconds each in `dev.sh`. |
| `AI_PROFILE`, `OLLAMA_URL`, `ANTHROPIC_API_KEY` | Select or configure the model provider. See [AI design](03-ai-design.md#3-profiles-and-models). |

## Decisions

| Decision | Choice | ADR |
|---|---|---|
| Deployment shape | One Spring Boot application split into feature modules (modular monolith) | [0001](adr/0001-modular-monolith.md) |
| AI boundary | Only the `ai` module imports Spring AI; the rest of the code sees plain Java interfaces and records | [0002](adr/0002-ai-behind-interfaces.md) |
| Model provider | Chosen by Spring profile: `ollama`, `cloud` or `fake-ai`; `ollama` and `cloud` share Ollama embeddings; `fake-ai` uses deterministic test vectors | [0003](adr/0003-provider-by-profile.md) |
| Slow AI work | Question generation and grading run asynchronously after commit; clients poll a job or listen on SSE | [0004](adr/0004-async-ai-work.md) |
| Identity | Keycloak issues tokens; tutor-api is an OAuth2 resource server and keeps its own `app_user` row per user | [0005](adr/0005-keycloak-resource-server.md) |
| Human in the loop | AI-generated questions need teacher approval before students see them, except in adaptive sets where they are labelled | [0006](adr/0006-human-review-of-ai-output.md) |

## Roles

| Role | Can |
|---|---|
| `ADMIN` | Manage users and links, review and publish lessons, see AI usage |
| `TEACHER` | Manage own courses, topics and lessons; generate and review questions; see class progress |
| `TUTOR` | See assigned students, assign practice, override AI grades |
| `STUDENT` | Read published lessons of enrolled courses, practise, see own progress, use tutor chat |
| `PARENT` | Read progress and notifications of linked children |

A user has exactly one role.

## Request flow for the core loop

1. A teacher writes a lesson and submits it; an admin publishes it.
2. Publishing emits `LessonPublished`. After commit, the lesson is chunked, embedded and stored in pgvector.
3. The teacher starts a generation job. The job retrieves the lesson's chunks, asks the model for questions as structured output, validates them and stores them as `DRAFT`. The teacher approves or rejects each.
4. A student starts a practice session and writes answers on the writing board, which autosaves drafts.
5. On submit, multiple choice answers are graded in code; written answers are graded by the model against the rubric. The result arrives over SSE.
6. Each grade updates the student's mastery of that topic. The next adaptive set targets the weakest topics.
7. The student, their parents and their tutor see progress; notifications appear in the inbox. When SMTP is configured, email also respects the recipient’s notification preferences.

## Documents

| File | Content |
|---|---|
| [01-module-design.md](01-module-design.md) | Modules, layer rules, events |
| [02-api-design.md](02-api-design.md) | Every REST and SSE endpoint |
| [03-ai-design.md](03-ai-design.md) | AI interfaces, prompts, profiles, fake model |
| [04-test-strategy.md](04-test-strategy.md) | Test levels and what each story must deliver |
| [05-database.md](05-database.md) | Schema and Flyway ownership |
| [07-key-flows.md](07-key-flows.md) | Sequence diagrams for indexing, generation, grading and chat |
| [openapi.yaml](openapi.yaml) | Springdoc export of the running API |
| [08-design-system.md](08-design-system.md) | Routes, screens and shared UI rules |
| [09-react-frontend.md](09-react-frontend.md) | React app: architecture, rules, decisions and the Angular to React map |
| [roadmap/ai-tutor.md](roadmap/ai-tutor.md) | Goal, NFRs, demo data and the backlog |
