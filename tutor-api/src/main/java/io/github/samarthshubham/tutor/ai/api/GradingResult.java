package io.github.samarthshubham.tutor.ai.api;

import java.util.List;

public record GradingResult(
    double score,
    List<CriterionScore> perCriterion,
    String feedback,
    List<String> misconceptions,
    String promptVersion,
    String model) {}
