# AI Tutor Platform

[![CI](https://github.com/samarthshubham/ai-tutor-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/samarthshubham/ai-tutor-platform/actions/workflows/ci.yml)

> **License notice:** This repository is provided for **viewing and evaluation purposes only.**
> No permission is granted to copy, modify, distribute, sublicense, or use the code in any form
> without explicit written permission from the author. See [LICENSE](./LICENSE) for full terms.

Teachers publish lessons and review generated questions. Students practise on a writing board, get rubric-based feedback and ask a tutor chat for help grounded in their course. Tutors can override grades and assign follow-up practice. Parents can see progress for their linked children.

![Writing board with a written answer and its feedback](docs/images/writing-board.png)

![Tutor chat with a source link to a published lesson](docs/images/tutor-chat.png)

## Architecture

![Browser, API, identity, database, model and monitoring services](docs/diagrams/system-context.png)

The Angular app signs in through Keycloak. The Spring Boot API owns the lessons, question bank, practice sessions and grades. PostgreSQL holds the application data and lesson vectors. Prometheus and Grafana show model-call metrics, and Mailpit catches local demo email.

## Quick start

Install Docker with the Compose plugin, Java 21, Node 22 with npm, Git, Bash, `curl`, and `jq`. Start Docker, clone this repository and open a terminal in the clone. When Ollama is already running, use `AI_PROFILE=fake-ai ./dev.sh` for a deterministic first seed.

```sh
./dev.sh
```

`dev.sh` asks which frontend to start: 1 for the Angular app (the default, also used when there is no terminal) or 2 for the React app in `tutor-react/`. Both serve on port 4310. `FRONTEND=react ./dev.sh` skips the question.

Wait for “The stack is running.” Keep that terminal open and run this from a second terminal in the clone.

```sh
./dev.sh seed
```

Open [the app](http://localhost:4310) and sign in as `student1` to see Grade 8 Science. The seed creates the demo school’s courses, published lessons, approved questions and practice history. Repeating the seed keeps the same counts and makes no writes. Stop the stack with `./dev.sh stop`.

| Role | Demo usernames | Local password |
|---|---|---|
| Administrator | `admin1` | `Admin#2026` |
| Teacher | `teacher1`, `teacher2` | `Teacher#2026` |
| Tutor | `tutor1` | `Tutor#2026` |
| Student | `student1`, `student2`, `student3` | `Student#2026` |
| Parent | `parent1`, `parent2` | `Parent#2026` |

Sign out before switching roles. These accounts belong to the local Keycloak demo realm.

## Five-minute demo

Use the local Ollama profile below for the model calls. Allow extra time on slower hardware for indexing, generation and grading. Seeded lessons and questions are already available while new model work is processing. If the local model fails a seed grade, a teacher or tutor can retry grading from the session results before repeating the seed.

1. As `teacher1`, open **Courses → Grade 8 Science**. Open **How plants make food** and choose **Revise lesson**. Make a brief edit and submit for review.
2. As `admin1`, open **Lesson review**, publish the revision and open the lesson. Wait for **Indexed** in the index status panel.
3. As `teacher1`, open **Question bank → Generate questions**. Select Grade 8 Science, the published lesson and Photosynthesis. Request one writing question, wait for the job, then review and approve a valid draft. If the local model produces an invalid batch, the job shows its failure and you can request another batch.
4. As `student1`, open **Practice** and start a standard Photosynthesis session for Grade 8 Science. Open a written question, enter an answer, wait for **Saved** and reload to check the draft. Submit an answer and watch the board update with its grade. Complete the session to see it under **Progress**. In **Practice**, choose **Let the tutor choose (adaptive)** for the same course. If the app reports that no questions are available, have the teacher add a new question in **Question bank** for a topic with a published lesson, then retry.
5. As `student1`, open **Tutor chat** for Grade 8 Science. Ask “Search my Grade 8 Science lessons for chlorophyll and why leaves are green. Use the course search tool and explain the result.” The answer streams and links to the lesson when course search returns a source. With an open written question, ask for a hint you can use to finish the answer. If the local model prints tool-call JSON in the reply, start a new conversation and ask for a hint about the lesson in plain language.
6. As `tutor1`, open **My students → Sam**. Open the results for a graded session, override a grade with feedback, and assign a follow-up set. As `parent1`, open **My children → Sam** and check the notification bell. See graded-session email in [Mailpit](http://localhost:8125).
7. As `admin1`, open **AI usage** for calls, failures, token counts and latency. Open the **AI usage** dashboard in [Grafana](http://localhost:3100) with the local Grafana login printed by `dev.sh`.

## Model profiles

The app chooses Ollama when its local endpoint answers, and otherwise starts with deterministic responses for development. For the local model demo, install and start Ollama, then pull the two models:

```sh
ollama pull llama3.2:3b
ollama pull nomic-embed-text
AI_PROFILE=ollama ./dev.sh
```

Stop the stack before restarting with another profile. Use `AI_PROFILE=fake-ai ./dev.sh` for deterministic local responses. To use the hosted Anthropic chat provider, set `ANTHROPIC_API_KEY` in your environment and start with `AI_PROFILE=cloud ./dev.sh`. The hosted chat profile still uses local Ollama for embeddings. Use separate local database volumes for real and fake models, for example by exporting a different `COMPOSE_PROJECT_NAME` for each profile before starting or stopping the stack.

## Documentation

- [Architecture, roles and decisions](docs/00-architecture.md)
- [Backend modules and events](docs/01-module-design.md)
- [API reference](docs/02-api-design.md) and [OpenAPI export](docs/openapi.yaml)
- [AI design and model profiles](docs/03-ai-design.md)
- [Test strategy](docs/04-test-strategy.md)
- [Database schema](docs/05-database.md)
- [Sequence diagrams](docs/07-key-flows.md)
- [Frontend design and routes](docs/08-design-system.md)
- [React frontend](docs/09-react-frontend.md) and its [study guide](docs/study/react/README.md)
- [Roadmap and demo data](docs/roadmap/ai-tutor.md)
- [Interview study guide](docs/study/00-overview.md)
