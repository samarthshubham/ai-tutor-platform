package io.github.samarthshubham.tutor.ai.api;

import java.util.List;

public record GenerationResult(
    List<GeneratedQuestion> questions, String promptVersion, String model, int skippedDuplicates) {}
