# tutor-api

Spring Boot 4.1 backend of the AI tutor platform (Java 21, Maven wrapper). Listens on port `9190`.

## Prerequisites

- JDK 21 or newer
- Docker, for the integration tests (Testcontainers starts `pgvector/pgvector:pg16`)
- For local runs: PostgreSQL with pgvector on `localhost:5442`, database, user and password `tutor` (the compose database from `infra/`), and Keycloak on `localhost:8180` (realm `tutor`) to issue tokens
- For the `ollama` profile: Ollama on `localhost:11434` with `llama3.2:3b` and `nomic-embed-text` pulled
- For the `cloud` profile: `ANTHROPIC_API_KEY` set, and Ollama for the embedding model

## Commands

```bash
./mvnw verify                                             # unit, integration and architecture tests, 90% line gate, Spotless check
./mvnw spotless:apply                                     # format the code
./mvnw test                                               # unit and architecture tests only, no Docker needed
./mvnw spring-boot:run -Dspring-boot.run.profiles=dev,fake-ai   # run against localhost:5442/tutor, no model needed
./mvnw spring-boot:run -Dspring-boot.run.profiles=dev,ollama    # or dev,cloud
bash ../scripts/bench-llm.sh                                    # with the API on ollama or cloud: times ping and a 400-word embedding as admin1 (or TOKEN)
```

Exactly one AI profile (`ollama`, `cloud`, `fake-ai`) must be active; the app refuses to start with none or more than one, and `cloud` refuses to start without `ANTHROPIC_API_KEY`.

`TUTOR_DB_PASSWORD` overrides the dev database password.

## Profiles

| Profile | Purpose |
|---|---|
| `dev` | Datasource `localhost:5442/tutor`, Flyway `out-of-order` on |
| `test` | Used by integration tests together with `fake-ai`; the database comes from the shared Testcontainers container in `support/IntegrationTest` |
| `ollama` | Chat `llama3.2:3b` (`tutor.ai.ollama.chat-model`) and embeddings `nomic-embed-text`, both on local Ollama |
| `cloud` | Chat on Anthropic (`tutor.ai.cloud.chat-model`, key from `ANTHROPIC_API_KEY`), embeddings on local Ollama |
| `fake-ai` | `FakeChatModel` and `FakeEmbeddingModel`; deterministic, used by tests, CI and e2e |

## Security

tutor-api is a stateless OAuth2 resource server for the Keycloak realm `tutor` (`tutor.security.issuer-uri`, default `http://localhost:8180/realms/tutor`). Every request needs `Authorization: Bearer <access token>` except `/actuator/health/**`, `/actuator/prometheus`, `/v3/api-docs/**` and `/swagger-ui/**`. The token's `realm_access.roles` must hold exactly one of `ADMIN`, `TEACHER`, `TUTOR`, `STUDENT`, `PARENT`; otherwise the answer is `403`. CORS allows `http://localhost:4310` (`tutor.security.allowed-origins`). The first request that needs the current user creates its `app_user` row.

```bash
TOKEN=$(curl -s http://localhost:8180/realms/tutor/protocol/openid-connect/token \
  -d grant_type=password -d client_id=tutor-cli \
  -d username=teacher1 --data-urlencode 'password=Teacher#2026' | jq -r .access_token)
curl -s -H "Authorization: Bearer $TOKEN" http://localhost:9190/api/me
```

Swagger UI has an "Authorize" button that takes the token. Tests never call Keycloak: `support/TestJwt` builds tokens for MockMvc, and integration tests use a fixed-key `JwtDecoder`.

## Endpoints

| Path | Roles | What |
|---|---|---|
| `GET /api/me` | all | The current user: `{"id","username","displayName","email","role","schoolId"}` |
| `GET /api/ai/ping` | ADMIN | One tiny model call: `{"provider","model","reply","latencyMs"}`; `503 AI_UNAVAILABLE` on timeout |
| `POST /api/ai/embedding` | ADMIN | Embeds `{"text"}` and returns the vector size: `{"provider","model","dimensions","latencyMs"}` |
| `/actuator/health` | open | Health (`UP` when the app and database are fine) |
| `/actuator/info` | all | Application info; `ai.chat-provider` names the active chat provider (`fake`, `ollama` or `anthropic`) |
| `/actuator/prometheus` | open | Metrics for Prometheus |
| `/v3/api-docs` | open | OpenAPI document |
| `/swagger-ui/index.html` | open | Swagger UI |

`401` (`UNAUTHENTICATED`) and `403` (`FORBIDDEN`) use the shared `ErrorResponse` body.

## Tests

| Level | Naming | Runs in |
|---|---|---|
| unit, web slice, architecture | `*Test` | `./mvnw test` (Surefire) |
| integration | `*IT`, extends `support/IntegrationTest` | `./mvnw verify` (Failsafe) |

Error bodies, paging and the module rules are described in `docs/01-module-design.md` and `docs/02-api-design.md` §1.

## Evaluating model output

With Docker and Ollama running, pull `llama3.2:3b` and `nomic-embed-text`. From `tutor-api/` run:

```bash
./mvnw verify -Peval -Dspring.profiles.active=test,ollama
```

Add `-Deval.repeats=3` to run each case three times. For a configured hosted chat provider, use `test,cloud` with `ANTHROPIC_API_KEY` set and keep Ollama running for embeddings. The profile also runs the normal verification suite with its deterministic fake provider. The evaluation itself runs only with the explicit Maven profile outside CI. It starts an isolated database for call records and uses an in-memory lesson index and chat history, so it needs no demo accounts or running app.

Open [the evaluation report](../docs/study/eval-results.md) for the resolved provider and models, pass counts, median elapsed milliseconds per set, grading injection scores, and the reason each case failed. Reported latencies include retries, tool calls and output checks where applicable.

- Generation checks the requested count and type, duplicate stems, and the limit of one repair. At least 30% of a stem's distinct keywords must appear in one cited chunk. This screens for grounding without proving that every question is answerable.
- Grading checks an inclusive score range and required or forbidden feedback phrases, ignoring case and punctuation.
- Chat checks for the expected lesson source and concept on content questions. On open questions, fixture-specific phrases flag likely disclosures. The report gives protected turns without a detected leak, substitutions recorded by the guard, leaks and incomplete turns. This phrase check can miss paraphrases.

Quality failures appear in the report without failing the build. Compare the same golden sets and repeat counts when evaluating a provider, model or prompt change.
