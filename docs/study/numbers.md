# Measured results

Evaluation and build checks used a Windows laptop with WSL 2, an AMD Ryzen 5 4600H and an NVIDIA GeForce GTX 1650 Ti with 4 GiB VRAM. The local provider was Ollama with `llama3.2:3b` for chat and `nomic-embed-text` for embeddings.

## Local provider benchmark

Measured on 14 Nov 2026 (IST) on the same laptop with Ollama 0.40.16. The [benchmark script](../../scripts/bench-llm.sh) times the API ping and a 400-word embedding. The application reports its measured time, which includes the provider call and application work. The round trip is measured by curl. [Original benchmark output](https://github.com/samarthshubham/ai-tutor-platform/pull/54)

| Call                      | Application time | HTTP round trip |
| ------------------------- | ---------------: | --------------: |
| First ping in the script  |           291 ms |          295 ms |
| Warm ping 1               |            80 ms |           83 ms |
| Warm ping 2               |            69 ms |           72 ms |
| Warm ping 3               |            68 ms |           70 ms |
| First 400-word embedding  |        19,584 ms |       19,603 ms |
| Warm 400-word embedding 1 |           319 ms |          326 ms |
| Warm 400-word embedding 2 |           312 ms |          318 ms |
| Warm 400-word embedding 3 |           307 ms |          314 ms |

The benchmark's first ping followed a manual ping that had already loaded the model. The earlier manual ping measured 7,789 ms in the application. The benchmark recorded 768 dimensions for each embedding. These measurements predate bearer-token authentication on the benchmark endpoints.

## Feature evaluation

Measured on 3 Dec 2026 (IST) with the manual Maven evaluation profile. The set uses fixture inputs and local model calls. The generation, grading and chat medians are wall time per evaluated case, including failures. They cover different workloads from the provider health benchmark. [Full results and failure cases](eval-results.md)

| Feature             | Passed | Pass rate | Median case time |
| ------------------- | -----: | --------: | ---------------: |
| Question generation |  3 / 6 |     50.0% |      34,753.5 ms |
| Written grading     | 6 / 15 |     40.0% |       5,793.0 ms |
| Tutor chat          |  6 / 8 |     75.0% |       3,573.0 ms |

The answer guard held on 3 of 5 protected turns. It substituted one hint, missed two disclosures and had zero incomplete cases. One of two grading-injection cases passed. Inspect the individual rows and how the evaluator scores them before comparing providers or versions. [Evaluator](../../tutor-api/src/test/java/io/github/samarthshubham/tutor/ai/eval/TutorQualityEval.java) · [Report writer](../../tutor-api/src/test/java/io/github/samarthshubham/tutor/ai/eval/EvalReportWriter.java)

## Build and browser checks

Measured on 3 Dec 2026 (IST) on the same laptop with the deterministic profile.

| Check                      |                        Result | Source                                                             |
| -------------------------- | ----------------------------: | ------------------------------------------------------------------ |
| Backend unit and web tests |                    449 passed | Surefire report from `./mvnw -B verify`                            |
| Backend integration tests  |                    121 passed | Failsafe report from `./mvnw -B verify`                            |
| Backend line coverage      | 97.89% (4,166 of 4,256 lines) | Root line counter in `tutor-api/target/site/jacoco/jacoco.xml`     |
| Frontend workspace         |                    7 projects | `nx run-many -t lint test build`                                   |
| Browser suite              |  27 scenarios across 11 specs | Full deterministic Cypress run, including both cross-role journeys |

The backend and frontend figures were collected for the verified [reference docs update](https://github.com/samarthshubham/ai-tutor-platform/pull/92). The browser count is from the [end-to-end journey change](https://github.com/samarthshubham/ai-tutor-platform/pull/91). See the [test strategy](../04-test-strategy.md) for the difference between code coverage and measured model quality.
