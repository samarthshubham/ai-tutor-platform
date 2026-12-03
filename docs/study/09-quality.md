# Testing, evaluation and observability

## What it does

- Checks code structure, API authorization and browser behavior before merging.
- Runs ordinary automated checks with deterministic model responses.
- Measures real local-model quality with a separate golden set evaluation.
- Records per-feature model outcomes, times and token counts when reported.
- Shows those signals through the administrator interface and Grafana.

## How it works

1. [`ModuleBoundaryTest.productionCodeRespectsModuleBoundaries`](../../tutor-api/src/test/java/io/github/samarthshubham/tutor/ModuleBoundaryTest.java) verifies cross-module dependencies. [`AuthorizationMatrix`](../../tutor-api/src/test/java/io/github/samarthshubham/tutor/support/AuthorizationMatrix.java) describes the expected API outcome per role and anonymous caller. CI runs annotations and gate rules in the [CI workflow](../../.github/workflows/ci.yml).
2. [`FakeChatModel.call`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/fake/FakeChatModel.java) serves predictable responses in the test profile. Browser [journeys](../../tutor-web/apps/tutor-app-e2e/src/features/journey-core.feature) verify the workflow across roles. The [suite selector](../../.github/scripts/e2e-suites.sh) decides which groups run on a change.
3. The manual Maven evaluation invokes [`TutorQualityEval.evaluateGoldenSets`](../../tutor-api/src/test/java/io/github/samarthshubham/tutor/ai/eval/TutorQualityEval.java) against golden generation, grading and chat fixtures. [`EvalReportWriter.write`](../../tutor-api/src/test/java/io/github/samarthshubham/tutor/ai/eval/EvalReportWriter.java) records pass counts, median latency and concrete failures.
4. Production code wraps provider calls through [`AiCallLogger.record`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/log/AiCallLogger.java) or [`AiCallLogger.recordStream`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/log/AiCallLogger.java). [`AiUsageService.usage`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/web/AiUsageService.java) summarizes database rows, and the [Grafana dashboard](../../infra/grafana/dashboards/ai-usage.json) queries Micrometer's exported metrics.

## Key code to read first

- [`ModuleBoundaryTest`](../../tutor-api/src/test/java/io/github/samarthshubham/tutor/ModuleBoundaryTest.java)
- [`AuthorizationMatrix`](../../tutor-api/src/test/java/io/github/samarthshubham/tutor/support/AuthorizationMatrix.java)
- [`TutorQualityEval`](../../tutor-api/src/test/java/io/github/samarthshubham/tutor/ai/eval/TutorQualityEval.java)
- [`EvalReportWriter`](../../tutor-api/src/test/java/io/github/samarthshubham/tutor/ai/eval/EvalReportWriter.java)
- [`AiCallLogger`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/log/AiCallLogger.java)
- [`AiUsageService`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/web/AiUsageService.java)

## Why this design

Deterministic CI and local-model evaluation cover different failure modes. The first can catch integration regressions repeatably. The second exposes nondeterminism, prompt failures and weak scores that a fake cannot find. Interfaces isolate models and let the same core services run against either provider. See [ADR 0002](../adr/0002-ai-behind-interfaces.md), [ADR 0003](../adr/0003-provider-by-profile.md) and the [test strategy](../04-test-strategy.md).

## What can go wrong and how the code handles it

A green test suite can coexist with low measured model pass rates. Treat the golden sets as evidence about the named provider and cases. A timeout or invalid response is recorded separately from a success. Call logs store feature, provider and outcome metadata without storing raw prompts or answer text. See [`AiCallLogger`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/log/AiCallLogger.java) and [measured results](numbers.md).

## What I would change at larger scale

I would keep labeled held-out cases, compare revisions against prior provider and prompt combinations, and attach quality, latency and cost signals to releases. In production I would alert on sustained changes in error ratio or queue age, then use traces to locate the slow step.

## Interview questions

1. **What does a module boundary test prove?** [`ModuleBoundaryTest.productionCodeRespectsModuleBoundaries`](../../tutor-api/src/test/java/io/github/samarthshubham/tutor/ModuleBoundaryTest.java) verifies which packages may import other modules. It complements the tests that exercise behavior.
2. **Why test anonymous access in each authorization matrix?** A role matrix helps catch both unwanted denial and accidental permission. See [`AuthorizationMatrix`](../../tutor-api/src/test/java/io/github/samarthshubham/tutor/support/AuthorizationMatrix.java).
3. **How is deterministic grading useful?** [`FakeChatModel`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/fake/FakeChatModel.java) lets a browser test assert timing-independent facts about displayed scores and feedback.
4. **What does the manual evaluation measure?** [`TutorQualityEval.evaluateGoldenSets`](../../tutor-api/src/test/java/io/github/samarthshubham/tutor/ai/eval/TutorQualityEval.java) checks structural generation, grading ranges and chat criteria for named local-model inputs.
5. **Failure. Why might a green CI build still leak an answer?** The fake models cannot reproduce every real output. [`TutorQualityEval`](../../tutor-api/src/test/java/io/github/samarthshubham/tutor/ai/eval/TutorQualityEval.java) tests protected turns against real output and reports misses.
6. **Failure. How can an administrator distinguish provider errors from successful calls?** [`AiCallLogger`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/log/AiCallLogger.java) records the outcome and [`AiUsageService.usage`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/web/AiUsageService.java) aggregates successes and failures by feature and interval.
7. **Why record prompt versions in the grade and question artifacts?** Changes can affect evaluation and student-facing results. The version in [`SpringAiAnswerGrader`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/grading/SpringAiAnswerGrader.java) and [`GenerationJobStore.complete`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/GenerationJobStore.java) ties output to the prompt used.
8. **Why avoid logging prompts for troubleshooting?** Learner data can be sensitive. [`AiCallLogger`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/ai/log/AiCallLogger.java) stores timing, counts and a bounded error description. The manual [evaluation](eval-results.md) uses synthetic fixtures.
