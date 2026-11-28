package io.github.samarthshubham.tutor.ai.grading;

import io.github.samarthshubham.tutor.ai.api.AiFeature;
import io.github.samarthshubham.tutor.ai.api.AnswerGrader;
import io.github.samarthshubham.tutor.ai.api.ContentSearch;
import io.github.samarthshubham.tutor.ai.api.CriterionScore;
import io.github.samarthshubham.tutor.ai.api.GradingRequest;
import io.github.samarthshubham.tutor.ai.api.GradingResult;
import io.github.samarthshubham.tutor.ai.api.InvalidModelOutputException;
import io.github.samarthshubham.tutor.ai.api.SearchQuery;
import io.github.samarthshubham.tutor.ai.config.AiProperties;
import io.github.samarthshubham.tutor.ai.log.AiCallLogger;
import io.github.samarthshubham.tutor.ai.prompt.PromptCatalog;
import java.util.List;
import java.util.Set;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.messages.SystemMessage;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

@Service
public class SpringAiAnswerGrader implements AnswerGrader {
  private final ContentSearch search;
  private final ChatClient client;
  private final AiCallLogger logger;
  private final GradingPrompt prompt;
  private final String version;
  private final String model;

  public SpringAiAnswerGrader(
      ContentSearch search,
      @Qualifier("gradingChatClient") ChatClient client,
      AiCallLogger logger,
      PromptCatalog catalog,
      AiProperties properties) {
    this.search = search;
    this.client = client;
    this.logger = logger;
    var source = catalog.get("grading");
    this.prompt = new GradingPrompt(source);
    this.version = source.version();
    this.model = properties.chat().model();
  }

  @Override
  public GradingResult grade(GradingRequest request) {
    if (!StringUtils.hasText(request.studentAnswer())) {
      var criteria =
          request.rubric().stream()
              .map(r -> new CriterionScore(r.criterion(), 0, r.maxPoints(), "No answer supplied."))
              .toList();
      return new GradingResult(
          0, criteria, "You submitted a blank answer.", List.of(), version, null);
    }
    var chunks =
        search.search(
            new SearchQuery(
                request.questionStem(), Set.of(request.courseId()), request.lessonId(), 4));
    String instructions = prompt.render(request, chunks);
    try {
      return call(request, instructions);
    } catch (InvalidModelOutputException e) {
      return call(
          request,
          instructions
              + "\nYour previous response failed validation. Check that every rubric label and maximum is copied exactly, in order. Return the complete corrected JSON.");
    }
  }

  private GradingResult call(GradingRequest request, String instructions) {
    return logger.record(
        AiFeature.GRADING,
        version,
        request.userId(),
        () ->
            client
                .prompt()
                .messages(
                    new SystemMessage(instructions),
                    new UserMessage("Grade the supplied student answer."))
                .call()
                .chatResponse(),
        response -> {
          var generation = response == null ? null : response.getResult();
          String activeModel = response == null ? null : response.getMetadata().getModel();
          return prompt.parse(
              generation == null ? null : generation.getOutput().getText(),
              request.rubric(),
              version,
              StringUtils.hasText(activeModel) ? activeModel : model);
        });
  }
}
