package io.github.samarthshubham.tutor.ai.grading;

import io.github.samarthshubham.tutor.ai.api.ContentChunk;
import io.github.samarthshubham.tutor.ai.api.CriterionScore;
import io.github.samarthshubham.tutor.ai.api.GradingRequest;
import io.github.samarthshubham.tutor.ai.api.GradingResult;
import io.github.samarthshubham.tutor.ai.api.InvalidModelOutputException;
import io.github.samarthshubham.tutor.ai.api.RubricItem;
import io.github.samarthshubham.tutor.ai.prompt.PromptCatalog.VersionedPrompt;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import org.springframework.ai.chat.prompt.PromptTemplate;
import org.springframework.ai.converter.BeanOutputConverter;
import org.springframework.util.StringUtils;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

final class GradingPrompt {
  private final PromptTemplate template;
  private final JsonMapper json =
      JsonMapper.builder()
          .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
          .disable(tools.jackson.databind.MapperFeature.ALLOW_COERCION_OF_SCALARS)
          .disable(DeserializationFeature.ACCEPT_FLOAT_AS_INT)
          .build();
  private final BeanOutputConverter<Reply> format = new BeanOutputConverter<>(Reply.class, json);

  GradingPrompt(VersionedPrompt source) {
    template = new PromptTemplate(source.template());
  }

  String render(GradingRequest request, List<ContentChunk> chunks) {
    String rubric =
        IntStream.range(0, request.rubric().size())
            .mapToObj(i ->
                (i + 1)
                    + ". "
                    + json.writeValueAsString(request.rubric().get(i))
                        .replace("<", "\\u003c")
                        .replace(">", "\\u003e"))
            .collect(Collectors.joining("\n"));
    return template.render(
        Map.of(
            "question",
            escape(request.questionStem()),
            "referenceAnswer",
            escape(request.referenceAnswer()),
            "rubric",
            rubric,
            "context",
            chunks.stream().map(c -> escape(c.text())).collect(Collectors.joining("\n\n")),
            "answer",
            escape(request.studentAnswer()),
            "format",
            format.getFormat()));
  }

  private static String escape(String s) {
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
  }

  GradingResult parse(String text, List<RubricItem> rubric, String version, String model) {
    Reply reply;
    try {
      reply = StringUtils.hasText(text) ? json.readValue(text, Reply.class) : null;
    } catch (JacksonException e) {
      throw invalid();
    }
    if (reply == null
        || reply.perCriterion() == null
        || reply.perCriterion().size() != rubric.size()
        || !StringUtils.hasText(reply.feedback())
        || reply.feedback().trim().split("\\s+").length > 120
        || reply.misconceptions() == null
        || reply.misconceptions().stream().anyMatch(s -> !StringUtils.hasText(s))) throw invalid();
    var scores =
        IntStream.range(0, rubric.size())
            .mapToObj(i -> {
              var expected = rubric.get(i);
              var actual = reply.perCriterion().get(i);
              if (actual == null
                  || !expected.criterion().equals(actual.criterion())
                  || actual.maxPoints() == null
                  || actual.maxPoints() != expected.maxPoints()
                  || actual.points() == null
                  || actual.points() < 0
                  || actual.points() > expected.maxPoints()
                  || !StringUtils.hasText(actual.comment())) throw invalid();
              return new CriterionScore(
                  expected.criterion(), actual.points(), expected.maxPoints(), actual.comment());
            })
            .toList();
    double score =
        100.0
            * scores.stream().mapToInt(CriterionScore::points).sum()
            / scores.stream().mapToInt(CriterionScore::maxPoints).sum();
    return new GradingResult(
        score, scores, reply.feedback(), List.copyOf(reply.misconceptions()), version, model);
  }

  private static InvalidModelOutputException invalid() {
    return new InvalidModelOutputException("The grading response did not match the rubric");
  }

  record Reply(
      Double score, List<Item> perCriterion, String feedback, List<String> misconceptions) {}

  record Item(String criterion, Integer points, Integer maxPoints, String comment) {}
}
