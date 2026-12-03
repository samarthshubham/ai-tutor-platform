package io.github.samarthshubham.tutor.ai.chat;

import io.github.samarthshubham.tutor.ai.api.ChatTurn;
import io.github.samarthshubham.tutor.ai.prompt.PromptCatalog.VersionedPrompt;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.ai.chat.prompt.PromptTemplate;

final class TutorChatPrompt {
  private final PromptTemplate template;

  TutorChatPrompt(VersionedPrompt source) {
    this.template = new PromptTemplate(source.template());
  }

  String render(ChatTurn turn) {
    String stems =
        turn.openQuestions().isEmpty()
            ? "None"
            : turn.openQuestions().stream()
                .map(question -> "- " + escape(question.stem()))
                .distinct()
                .collect(Collectors.joining("\n"));
    return template.render(Map.of("course", escape(turn.courseTitle()), "stems", stems));
  }

  static String escape(String text) {
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
  }
}
