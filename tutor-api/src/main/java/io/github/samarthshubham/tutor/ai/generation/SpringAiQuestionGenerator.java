package io.github.samarthshubham.tutor.ai.generation;

import io.github.samarthshubham.tutor.ai.api.AiFeature;
import io.github.samarthshubham.tutor.ai.api.ContentChunk;
import io.github.samarthshubham.tutor.ai.api.ContentSearch;
import io.github.samarthshubham.tutor.ai.api.GenerationRequest;
import io.github.samarthshubham.tutor.ai.api.GenerationResult;
import io.github.samarthshubham.tutor.ai.api.InvalidModelOutputException;
import io.github.samarthshubham.tutor.ai.api.QuestionGenerator;
import io.github.samarthshubham.tutor.ai.api.SearchQuery;
import io.github.samarthshubham.tutor.ai.config.AiProperties;
import io.github.samarthshubham.tutor.ai.log.AiCallLogger;
import io.github.samarthshubham.tutor.ai.prompt.PromptCatalog;
import io.github.samarthshubham.tutor.common.api.ConflictException;
import java.util.List;
import java.util.Set;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.messages.SystemMessage;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import tools.jackson.core.JacksonException;

@Service
public class SpringAiQuestionGenerator implements QuestionGenerator {

  private static final int CONTEXT_CHUNKS = 6;

  private final ContentSearch search;
  private final ChatClient chatClient;
  private final AiCallLogger logger;
  private final QuestionGenerationPrompt prompt;
  private final String model;

  public SpringAiQuestionGenerator(
      ContentSearch search,
      @Qualifier("questionGenerationChatClient") ChatClient chatClient,
      AiCallLogger logger,
      PromptCatalog catalog,
      AiProperties properties) {
    this.search = search;
    this.chatClient = chatClient;
    this.logger = logger;
    this.prompt = new QuestionGenerationPrompt(catalog.get("question-generation"));
    this.model = properties.chat().model();
  }

  @Override
  public GenerationResult generate(GenerationRequest request) {
    List<ContentChunk> chunks =
        search.search(
            new SearchQuery(
                request.topicName(),
                Set.of(request.courseId()),
                request.lessonId(),
                CONTEXT_CHUNKS));
    if (chunks.isEmpty()) {
      throw new ConflictException("lesson has no indexed content");
    }
    String system = prompt.render(request, chunks);
    return logger.record(
        AiFeature.QUESTION_GEN,
        prompt.version(),
        request.userId(),
        () ->
            chatClient
                .prompt()
                .messages(
                    new SystemMessage(system),
                    new UserMessage("Generate the requested practice questions."))
                .call()
                .chatResponse(),
        this::parse);
  }

  private GenerationResult parse(ChatResponse response) {
    var generation = response == null ? null : response.getResult();
    String text = generation == null ? null : generation.getOutput().getText();
    if (!StringUtils.hasText(text)) {
      throw new InvalidModelOutputException("Question generation returned an empty response");
    }
    QuestionGenerationPrompt.QuestionBatch batch;
    try {
      batch = prompt.converter().convert(text);
    } catch (JacksonException e) {
      throw new InvalidModelOutputException("Question generation returned invalid JSON");
    }
    if (batch == null || batch.questions() == null) {
      throw new InvalidModelOutputException("Question generation returned no question list");
    }
    String reportedModel = response.getMetadata().getModel();
    return new GenerationResult(
        batch.questions(),
        prompt.version(),
        StringUtils.hasText(reportedModel) ? reportedModel : model);
  }
}
