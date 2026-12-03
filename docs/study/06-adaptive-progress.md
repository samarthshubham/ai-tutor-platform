# Mastery, adaptive practice and progress

## What it does

- Computes a topic score from a student's effective grades.
- Gives newer attempts more influence over that score.
- Groups scores into bands and exposes them on progress screens.
- Selects new questions for weak or unfamiliar topics.
- Supports individual progress views and course-level summaries.

## How it works

1. [`MasteryListener.graded`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/service/MasteryListener.java) consumes an attempt-grade event. It reads the student’s effective grade history in that topic through [`PracticeQuery.effectiveTopicGrades`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/api/PracticeQuery.java).
2. [`MasteryCalculator.calculate`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/service/MasteryCalculator.java) starts at the first score divided by 100. Each later score moves the value 30% toward the new score. The result is rounded to three decimals.
3. [`PracticeSessionController.start`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/web/PracticeSessionController.java) routes adaptive requests to [`AdaptiveSessionService.start`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/AdaptiveSessionService.java). [`AdaptivePlanningService.plan`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/service/AdaptivePlanningService.java) combines mastery with the available bank, and [`AdaptiveSelector.select`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/service/AdaptiveSelector.java) orders topics by weakness before assigning places and difficulty targets.
4. [`AdaptiveSessionService.start`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/AdaptiveSessionService.java) tries approved, unattempted bank items. It can ask the generator to fill gaps from indexed, published lessons within a budget, then persists the session. [`ProgressController.student`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/web/ProgressController.java) and [`ProgressController.course`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/web/ProgressController.java) delegate to [`ProgressService.student`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/service/ProgressService.java) and [`ProgressService.course`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/service/ProgressService.java) for the appropriate view.

## Key code to read first

- [`MasteryListener`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/service/MasteryListener.java)
- [`MasteryCalculator`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/service/MasteryCalculator.java)
- [`AdaptiveSelector`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/service/AdaptiveSelector.java)
- [`AdaptiveSessionService`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/AdaptiveSessionService.java)
- [`ProgressService`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/service/ProgressService.java)

## Why this design

An exponentially weighted score needs only a clear ordering and recent outcomes to calculate. An equally weighted average responds more slowly to recent improvement. More complex student models would need stronger training data and validation. Recomputing after a grade update helps an override replace the right historical value. Adaptive selection uses curated questions first, with labeled generated items and a subsequent review path when the bank runs short. See [ADR 0006](../adr/0006-human-review-of-ai-output.md) and the [module design](../01-module-design.md).

## What can go wrong and how the code handles it

An empty bank and unusable generation can leave zero eligible items. The service reports a conflict in that case and can return a smaller set when some placements were filled. The teacher can add approved items before the next attempt. Concurrent calls must recheck access and availability when writing. See [`AdaptiveSessionService.persist`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/AdaptiveSessionService.java).

## What I would change at larger scale

I would compare topic selection against observed learning gains and check for too little coverage of stronger topics. With more submissions, I would benchmark synchronous recalculation and consider an idempotent projection for progress reads. The grade history would remain authoritative for replay.

## Interview questions

1. **Why weight recent grades more?** Recent work can better reflect current understanding. [`MasteryCalculator.calculate`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/service/MasteryCalculator.java) moves the score toward each later grade by a fixed 0.3 weight.
2. **How does a grade override affect mastery?** [`MasteryListener.graded`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/service/MasteryListener.java) recomputes from effective grades rather than appending the override as another independent attempt.
3. **How do topics with no grade rank?** [`AdaptiveSelector.select`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/service/AdaptiveSelector.java) sorts them with a low default before setting difficulty using a neutral score.
4. **Why start with approved bank items?** It reuses reviewed material and avoids a provider round trip. See [`AdaptiveSessionService.selectFromBank`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/AdaptiveSessionService.java).
5. **Failure. What if the provider times out while filling shortages?** [`AdaptiveSessionService.generate`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/AdaptiveSessionService.java) bounds how long generation can take. [`AdaptiveSessionService.persist`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/AdaptiveSessionService.java) uses the available items when possible.
6. **Failure. How is an entirely empty result handled?** [`AdaptiveSessionService.persist`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/practice/service/AdaptiveSessionService.java) throws a conflict. Adding unattempted approved questions lets the next request use the bank.
7. **Why have both a student and course progress endpoint?** The questions and authorization differ. [`ProgressService.student`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/service/ProgressService.java) summarizes a student's accessible records, and [`ProgressService.course`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/service/ProgressService.java) builds a staff view across a course.
8. **Why is availability part of the ranking?** When two topics have equal mastery, [`AdaptiveSelector.select`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/mastery/service/AdaptiveSelector.java) prefers topics with more opportunities available.
