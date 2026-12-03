package io.github.samarthshubham.tutor.ai.fake;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import io.github.samarthshubham.tutor.ai.api.QuestionType;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.ai.chat.messages.SystemMessage;
import org.springframework.ai.chat.messages.ToolResponseMessage;
import org.springframework.ai.chat.messages.ToolResponseMessage.ToolResponse;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.prompt.Prompt;
import tools.jackson.databind.json.JsonMapper;

class FakeChatModelTest {

  private final FakeChatModel model = new FakeChatModel();

  private static Prompt prompt(String system) {
    return new Prompt(List.of(new SystemMessage(system), new UserMessage("ping")));
  }

  @Test
  void pingPromptGetsPongWithModelAndUsage() {
    ChatResponse response = model.call(prompt("feature: PING\nReply with pong."));

    assertThat(response.getResult().getOutput().getText()).isEqualTo("pong");
    assertThat(response.getMetadata().getModel()).isEqualTo("fake");
    assertThat(response.getMetadata().getUsage().getPromptTokens()).isPositive();
    assertThat(response.getMetadata().getUsage().getCompletionTokens()).isEqualTo(1);
  }

  @ParameterizedTest
  @EnumSource(QuestionType.class)
  void returnsRequestedCountAndTypeWithFirstChunkCitation(QuestionType type) {
    String source = "00000000-0000-0000-0000-000000000042";
    Prompt request =
        prompt(
            """
            feature: QUESTION_GEN
            Type: %s
            Count: 3
            <lesson_content>
            Chunk ID: %s
            First passage.
            Chunk ID: 00000000-0000-0000-0000-000000000043
            Second passage.
            </lesson_content>
            """
                .formatted(type.name(), source));

    String reply = model.call(request).getResult().getOutput().getText();
    var questions = JsonMapper.builder().build().readTree(reply).path("questions");

    assertThat(questions)
        .hasSize(3)
        .allSatisfy(question -> {
          assertThat(question.path("type").asString()).isEqualTo(type.name());
          assertThat(question.path("sourceChunkIds").get(0).asString()).isEqualTo(source);
        });
  }

  @Test
  void gradingNamesThePhotosynthesisMisconception() {
    var request =
        prompt(
            """
            feature: GRADING
            <rubric>
            1. {"criterion":"Cites a lesson fact","maxPoints":5}
            </rubric>
            <student_answer>Oxygen IS an input for photosynthesis.</student_answer>
            """);

    String reply = model.call(request).getResult().getOutput().getText();
    assertThat(JsonMapper.builder().build().readTree(reply).path("misconceptions"))
        .singleElement()
        .satisfies(
            item -> assertThat(item.asString()).isEqualTo("Oxygen is released by photosynthesis."));
  }

  @Test
  void streamsOneLessonSearchThenRepliesAfterTheToolResult() {
    var system = new SystemMessage("feature: CHAT");
    var query = "Water cycle: \"runoff\"";
    var user =
        new UserMessage("<student_message>Search my lessons for: " + query + "</student_message>");
    var output =
        model.stream(new Prompt(List.of(system, user))).single().block().getResult().getOutput();

    assertThat(output.getToolCalls())
        .singleElement()
        .satisfies(tool -> {
          assertThat(tool.name()).isEqualTo("searchCourseContent");
          assertThat(
                  JsonMapper.builder().build().readTree(tool.arguments()).path("query").asString())
              .isEqualTo(query);
        });

    var tool = output.getToolCalls().getFirst();
    var result =
        ToolResponseMessage.builder()
            .responses(List.of(new ToolResponse(tool.id(), tool.name(), "See the lesson.")))
            .build();
    assertThat(streamedText(new Prompt(List.of(system, user, output, result))))
        .startsWith("What does your lesson say");
  }

  @Test
  void usesCannedRepliesOutsideAnExplicitChatSearch() {
    var chat = new SystemMessage("feature: CHAT");
    var prompt = new UserMessage("<student_message>Search my lessons for: water</student_message>");
    assertThat(streamedText(new Prompt(List.of(new SystemMessage("feature: PING"), prompt))))
        .isEqualTo("pong");
    assertThat(
            streamedText(
                new Prompt(
                    List.of(
                        chat,
                        new UserMessage(
                            "<student_message>Search my lessons for:   </student_message>")))))
        .startsWith("What does your lesson say");
    assertThat(
            streamedText(
                new Prompt(
                    List.of(
                        chat, new UserMessage("<student_message>Search my lessons for: water")))))
        .startsWith("What does your lesson say");
    assertThat(
            streamedText(
                new Prompt(
                    List.of(
                        chat,
                        new UserMessage(
                            "<student_message>How do clouds form?</student_message>")))))
        .startsWith("What does your lesson say");
    model.enqueue("Scripted reply");
    assertThat(streamedText(new Prompt(List.of(chat, prompt)))).isEqualTo("Scripted reply");
  }

  private String streamedText(Prompt request) {
    return model.stream(request)
        .map(chunk -> {
          var output = chunk.getResult().getOutput();
          assertThat(output.getToolCalls()).isEmpty();
          return output.getText();
        })
        .collectList()
        .map(parts -> String.join("", parts))
        .block();
  }

  @Test
  void enqueuedReplyIsReturnedOnceThenCannedReplyAgain() {
    model.enqueue("custom");

    assertThat(model.call(prompt("feature: PING")).getResult().getOutput().getText())
        .isEqualTo("custom");
    assertThat(model.call(prompt("feature: PING")).getResult().getOutput().getText())
        .isEqualTo("pong");
  }

  @Test
  void failNextThrowsOnceInOrder() {
    IllegalStateException failure = new IllegalStateException("timeout");
    model.failNext(failure);
    model.enqueue("after");

    assertThatThrownBy(() -> model.call(prompt("feature: PING"))).isSameAs(failure);
    assertThat(model.call(prompt("feature: PING")).getResult().getOutput().getText())
        .isEqualTo("after");
  }

  @Test
  void promptWithoutMarkerFails() {
    assertThatThrownBy(() -> model.call(new Prompt(new UserMessage("hello"))))
        .isInstanceOf(IllegalStateException.class)
        .hasMessageContaining("no 'feature: <AiFeature>' marker");
  }

  @Test
  void featureWithoutCannedReplyFails() {
    assertThatThrownBy(() -> model.call(prompt("feature: INDEXING")))
        .isInstanceOf(IllegalStateException.class)
        .hasMessageContaining("INDEXING");
  }

  @Test
  void emptyReplyCountsZeroCompletionTokens() {
    model.enqueue(" ");

    assertThat(model.call(prompt("feature: PING")).getMetadata().getUsage().getCompletionTokens())
        .isZero();
  }
}
