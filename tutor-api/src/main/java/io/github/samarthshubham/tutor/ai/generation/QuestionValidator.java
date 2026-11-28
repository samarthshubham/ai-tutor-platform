package io.github.samarthshubham.tutor.ai.generation;

import io.github.samarthshubham.tutor.ai.api.GeneratedQuestion;
import io.github.samarthshubham.tutor.ai.api.GenerationRequest;
import io.github.samarthshubham.tutor.ai.api.QuestionRules;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

final class QuestionValidator {

  Batch validate(List<GeneratedQuestion> questions, GenerationRequest request, Set<UUID> chunkIds) {
    List<GeneratedQuestion> valid = new ArrayList<>();
    List<String> problems = new ArrayList<>();
    for (int index = 0; index < questions.size(); index++) {
      GeneratedQuestion question = questions.get(index);
      List<String> errors = problems(question, request, chunkIds);
      if (errors.isEmpty()) {
        valid.add(question);
      } else {
        for (String error : errors) {
          problems.add("Question " + (index + 1) + ": " + error);
        }
      }
    }
    if (valid.size() < request.count()) {
      problems.add("Return " + request.count() + " valid questions.");
    }
    return new Batch(List.copyOf(valid), List.copyOf(problems));
  }

  private List<String> problems(
      GeneratedQuestion question, GenerationRequest request, Set<UUID> chunkIds) {
    List<String> errors = new ArrayList<>(QuestionRules.problems(question));
    if (question == null) {
      return errors;
    }
    if (question.type() != request.type()) {
      errors.add("Set type to " + request.type() + ".");
    }
    List<UUID> sources = question.sourceChunkIds();
    if (sources == null
        || sources.isEmpty()
        || sources.stream().anyMatch(id -> id == null || !chunkIds.contains(id))) {
      errors.add("Cite at least one supplied lesson chunk and use only supplied chunk IDs.");
    }
    return errors;
  }

  record Batch(List<GeneratedQuestion> valid, List<String> problems) {}
}
