package io.github.samarthshubham.tutor.ai.generation;

import io.github.samarthshubham.tutor.ai.api.ContentChunk;
import io.github.samarthshubham.tutor.ai.api.GeneratedQuestion;
import io.github.samarthshubham.tutor.ai.api.GenerationRequest;
import io.github.samarthshubham.tutor.ai.prompt.PromptCatalog.VersionedPrompt;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.ai.chat.prompt.PromptTemplate;
import org.springframework.ai.converter.BeanOutputConverter;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

final class QuestionGenerationPrompt {

  private final VersionedPrompt source;
  private final PromptTemplate template;
  private final JsonMapper json =
      JsonMapper.builder().enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS).build();
  private final BeanOutputConverter<QuestionBatch> converter =
      new BeanOutputConverter<>(QuestionBatch.class, json);
  private final BeanOutputConverter<RawBatch> rawConverter =
      new BeanOutputConverter<>(RawBatch.class, json);

  QuestionGenerationPrompt(VersionedPrompt source) {
    this.source = source;
    this.template = new PromptTemplate(source.template());
  }

  String version() {
    return source.version();
  }

  BeanOutputConverter<QuestionBatch> converter() {
    return converter;
  }

  QuestionBatch parse(String response) {
    RawBatch batch = rawConverter.convert(response);
    if (batch == null || batch.questions() == null) {
      return null;
    }
    return new QuestionBatch(batch.questions().stream().map(this::parseQuestion).toList());
  }

  private GeneratedQuestion parseQuestion(JsonNode item) {
    try {
      return json.treeToValue(item, GeneratedQuestion.class);
    } catch (JacksonException e) {
      return null;
    }
  }

  String render(GenerationRequest request, List<ContentChunk> chunks) {
    return template.render(
        Map.of(
            "context", context(chunks),
            "topic", escapeMarkup(request.topicName().replaceAll("\\R", " ")),
            "type", request.type().name(),
            "difficulty", describeDifficulty(request.difficulty()),
            "count", Integer.toString(request.count()),
            "format", converter.getFormat()));
  }

  static String context(List<ContentChunk> chunks) {
    return chunks.stream()
        .map(chunk -> "Chunk ID: " + chunk.chunkId() + "\n" + escapeMarkup(chunk.text()))
        .collect(Collectors.joining("\n\n"));
  }

  static String escapeMarkup(String text) {
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
  }

  static String describeDifficulty(int difficulty) {
    return switch (difficulty) {
      case 1 -> "1 — recall a fact";
      case 2 -> "2 — explain in own words";
      case 3 -> "3 — apply to a new example";
      case 4 -> "4 — compare or analyse";
      case 5 -> "5 — evaluate or justify";
      default -> throw new IllegalArgumentException("Difficulty must be between 1 and 5");
    };
  }

  record RawBatch(List<JsonNode> questions) {}

  record QuestionBatch(List<GeneratedQuestion> questions) {}
}
