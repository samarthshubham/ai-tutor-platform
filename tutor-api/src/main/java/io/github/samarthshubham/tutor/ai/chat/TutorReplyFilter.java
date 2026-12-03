package io.github.samarthshubham.tutor.ai.chat;

import io.github.samarthshubham.tutor.ai.chat.SpringAiTutorChat.UnusableReply;
import java.util.List;
import java.util.regex.Pattern;
import org.springframework.ai.chat.client.ChatClientResponse;
import org.springframework.ai.chat.messages.AssistantMessage;
import org.springframework.ai.chat.model.ChatResponse;
import org.springframework.ai.chat.model.Generation;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

final class TutorReplyFilter {
  private static final Pattern START = Pattern.compile("[<{&\"]");
  private static final String TOOL_NAMES =
      TutorTools.SEARCH + "|" + TutorTools.WEAK_TOPICS + "|" + TutorTools.RECENT_ATTEMPTS;
  private static final String TAG =
      "(?:<|&lt;)/?(?:course|open_practice_questions|lesson_content|student_message|"
          + TOOL_NAMES
          + ")";
  private static final String TOOL_MEMBER =
      "\"(?:name|tool|function)\"\\s*:\\s*\"(?:" + TOOL_NAMES + ")";
  private static final String TOOL_OBJECT =
      "\\{\\s*(?:\"function\"\\s*:\\s*\\{\\s*)?" + TOOL_MEMBER;
  private static final Pattern TAG_MARKER =
      Pattern.compile(TAG + "(?=[/>\\s]|&gt;)", Pattern.CASE_INSENSITIVE);
  private static final Pattern TOOL_MARKER =
      Pattern.compile("(?:" + TOOL_OBJECT + "|" + TOOL_MEMBER + ")\"");
  private static final Pattern TRUNCATED_TAG =
      Pattern.compile(TAG + "\\z", Pattern.CASE_INSENSITIVE);
  private static final Pattern TRUNCATED_TOOL =
      Pattern.compile("(?:" + TOOL_OBJECT + "|" + TOOL_MEMBER + ")\\z");

  private final StringBuilder pending = new StringBuilder();

  static Flux<ChatClientResponse> apply(Flux<ChatClientResponse> responses) {
    return Flux.defer(() -> {
      var buffer = new TutorReplyFilter();
      var last = new ChatClientResponse[1];
      return responses
          .concatMap(response -> {
            last[0] = response;
            var chat = response.chatResponse();
            var result = chat == null ? null : chat.getResult();
            var text = result == null ? null : result.getOutput().getText();
            if (text == null || text.isEmpty()) {
              return Mono.just(response);
            }
            var part = buffer.append(text);
            var safe =
                Mono.just(text.equals(part.text()) ? response : withText(response, part.text()));
            return part.artifact() ? safe.concatWith(Mono.error(new UnusableReply())) : safe;
          })
          .concatWith(
              Mono.defer(() -> {
                var part = buffer.finish();
                if (part.artifact()) {
                  return Mono.error(new UnusableReply());
                }
                return part.text().isEmpty()
                    ? Mono.empty()
                    : Mono.just(withText(last[0], part.text()));
              }));
    });
  }

  static boolean containsArtifact(String text) {
    if (text == null || text.isEmpty()) {
      return false;
    }
    var filter = new TutorReplyFilter();
    return filter.append(text).artifact() || filter.finish().artifact();
  }

  Part append(String chunk) {
    pending.append(chunk);
    return scan(false);
  }

  Part finish() {
    return scan(true);
  }

  private Part scan(boolean complete) {
    var starts = START.matcher(pending);
    while (starts.find()) {
      int offset = starts.start();
      char start = pending.charAt(offset);
      boolean json = start == '{' || start == '"';
      var marker =
          (json ? TOOL_MARKER : TAG_MARKER).matcher(pending).region(offset, pending.length());
      if (marker.lookingAt()
          || (complete
              && (json ? TRUNCATED_TOOL : TRUNCATED_TAG)
                  .matcher(pending)
                  .region(offset, pending.length())
                  .lookingAt())) {
        return new Part(pending.substring(0, offset), true);
      }
      if (!complete && marker.hitEnd()) {
        return new Part(take(offset), false);
      }
    }
    return new Part(take(pending.length()), false);
  }

  private String take(int length) {
    String text = pending.substring(0, length);
    pending.delete(0, length);
    return text;
  }

  private static ChatClientResponse withText(ChatClientResponse response, String text) {
    return response
        .mutate()
        .chatResponse(
            new ChatResponse(
                List.of(new Generation(new AssistantMessage(text))),
                response.chatResponse().getMetadata()))
        .build();
  }

  record Part(String text, boolean artifact) {}
}
