package io.github.samarthshubham.tutor.ai.generation;

import static org.assertj.core.api.Assertions.assertThat;

import io.github.samarthshubham.tutor.ai.api.GeneratedQuestion;
import io.github.samarthshubham.tutor.ai.api.GenerationRequest;
import io.github.samarthshubham.tutor.ai.api.QuestionRules;
import io.github.samarthshubham.tutor.ai.api.QuestionType;
import io.github.samarthshubham.tutor.ai.api.RubricItem;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

class QuestionValidatorTest {

  private static final String STEM = "How does the plant grow?";
  private static final UUID CHUNK = UUID.randomUUID();
  private static final List<String> OPTIONS = List.of("a", "b", "c", "d");
  private static final List<RubricItem> RUBRIC = List.of(new RubricItem("Names light", 1));

  @ParameterizedTest
  @MethodSource("badQuestions")
  void reportsEachIntrinsicProblem(GeneratedQuestion question, String error) {
    assertThat(QuestionRules.problems(question)).containsExactly(error);
  }

  static Stream<Arguments> badQuestions() {
    return Stream.of(
        Arguments.of(choice("Short", OPTIONS, 0), "Provide a stem of 10 to 2000 characters."),
        Arguments.of(
            choice("s".repeat(2001), OPTIONS, 0), "Provide a stem of 10 to 2000 characters."),
        Arguments.of(
            choice(STEM, List.of("a", "b", "c"), 0),
            "Provide exactly four distinct non-blank options."),
        Arguments.of(
            choice(STEM, List.of("a", "b", " b ", "d"), 0),
            "Provide exactly four distinct non-blank options."),
        Arguments.of(
            choice(STEM, List.of("a", "b", " ", "d"), 0),
            "Provide exactly four distinct non-blank options."),
        Arguments.of(choice(STEM, OPTIONS, null), "Set correctOption to an integer from 0 to 3."),
        Arguments.of(choice(STEM, OPTIONS, 4), "Set correctOption to an integer from 0 to 3."),
        Arguments.of(written(null, RUBRIC, null, null), "Provide a non-blank reference answer."),
        Arguments.of(written("Light", List.of(), null, null), "Provide one to six rubric items."),
        Arguments.of(
            written("Light", java.util.Collections.nCopies(7, RUBRIC.getFirst()), null, null),
            "Provide one to six rubric items."),
        Arguments.of(
            written("Light", List.of(new RubricItem("Names light", 11)), null, null),
            "Set each rubric item's maxPoints to an integer from 1 to 10."),
        Arguments.of(
            written("Light", List.of(new RubricItem("Names light", 0)), null, null),
            "Set each rubric item's maxPoints to an integer from 1 to 10."),
        Arguments.of(
            written("Light", List.of(new RubricItem("", 1)), null, null),
            "Provide a non-blank criterion for each rubric item."),
        Arguments.of(
            written("Light", RUBRIC, OPTIONS, null), "Set options and correctOption to null."),
        Arguments.of(written("Light", RUBRIC, null, 0), "Set options and correctOption to null."),
        Arguments.of(
            new GeneratedQuestion(STEM, null, null, null, null, null, List.of()),
            "Set the type to MCQ, SHORT, or WRITING."));
  }

  @Test
  void checksRequestedTypeAndBothMissingAndUnknownSources() {
    var request = new GenerationRequest(null, null, null, "Plants", QuestionType.SHORT, 1, 1);
    var wrongType = choice(STEM, OPTIONS, 0);
    var missingSource =
        new GeneratedQuestion(STEM, QuestionType.SHORT, null, null, "Light", RUBRIC, List.of());
    var valid = written("Light", RUBRIC, null, null);
    var result =
        new QuestionValidator()
            .validate(List.of(wrongType, missingSource, valid), request, Set.of(UUID.randomUUID()));
    assertThat(result.valid()).isEmpty();
    assertThat(result.problems())
        .containsExactly(
            "Question 1: Set type to SHORT.",
            "Question 1: Cite at least one supplied lesson chunk and use only supplied chunk IDs.",
            "Question 2: Cite at least one supplied lesson chunk and use only supplied chunk IDs.",
            "Question 3: Cite at least one supplied lesson chunk and use only supplied chunk IDs.",
            "Return 1 valid questions.");
    assertThat(QuestionRules.problems(valid)).isEmpty();
  }

  private static GeneratedQuestion choice(String stem, List<String> options, Integer answer) {
    return new GeneratedQuestion(
        stem, QuestionType.MCQ, options, answer, null, null, List.of(CHUNK));
  }

  private static GeneratedQuestion written(
      String answer, List<RubricItem> rubric, List<String> options, Integer correct) {
    return new GeneratedQuestion(
        STEM, QuestionType.SHORT, options, correct, answer, rubric, List.of(CHUNK));
  }
}
