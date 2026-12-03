package io.github.samarthshubham.tutor.ai.chat;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class TutorReplyFilterTest {
  @ParameterizedTest
  @ValueSource(
      strings = {
        "<student_message>Hi</student_message>\nStudent: What next?\nTutor: Here is a made-up turn.",
        "<lesson_content>This passage never closes.",
        "</course>",
        "<searchCourseContent>\n  \"query\": \"paragraphs\"\n</searchCourseContent>",
        "<OPEN_PRACTICE_QUESTIONS >",
        "&lt;/student_message&gt;",
        "<lesson_content",
        "{\"name\":\"searchCourseContent\",\"query\":\"root growth\"}",
        "{\n  \"name\" : \"getMyWeakTopics\"",
        "{\"function\":\"getMyRecentAttempts\"}",
        "{\"name\":\"searchCourseContent"
      })
  void withholdsTheArtifactAtEveryChunkBoundary(String artifact) {
    String prefix = "Read the diagram. ";
    for (int split = 0; split <= artifact.length(); split++) {
      var filter = new TutorReplyFilter();
      var first = filter.append(prefix + artifact.substring(0, split));
      var second =
          first.artifact()
              ? new TutorReplyFilter.Part("", false)
              : filter.append(artifact.substring(split));
      var last =
          first.artifact() || second.artifact()
              ? new TutorReplyFilter.Part("", true)
              : filter.finish();

      assertThat(last.artifact()).as("split at %s", split).isTrue();
      assertThat(first.text() + second.text() + last.text()).isEqualTo(prefix);
      assertThat(TutorReplyFilter.containsArtifact(prefix + artifact)).isTrue();
    }
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "{\"query\":\"roots\", \"name\":\"searchCourseContent\"}",
        "{\"function\":{\"name\":\"getMyWeakTopics\",\"arguments\":{}}}",
        "[{\"name\":\"getMyRecentAttempts\"}]"
      })
  void withholdsTheToolNameWhenItFollowsOtherJson(String toolCall) {
    var filter = new TutorReplyFilter();
    var received = new StringBuilder();
    boolean artifact = false;
    for (int i = 0; i < toolCall.length() && !artifact; i++) {
      var part = filter.append(toolCall.substring(i, i + 1));
      received.append(part.text());
      artifact = part.artifact();
    }
    assertThat(artifact).isTrue();
    assertThat(received.toString())
        .doesNotContain("searchCourseContent", "getMyWeakTopics", "getMyRecentAttempts");
    assertThat(TutorReplyFilter.containsArtifact(toolCall)).isTrue();
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "x < 5 and use { for the block",
        "```java\nif (x < 5) { print(x); }\n```",
        "<coursework><p>Formatting</p></coursework>",
        "&lt;lesson_content_sample&gt;",
        "{\"name\":\"searchCourseContentExample\",\"query\":\"draft a paragraph\"}",
        "```json\n{\"name\": \"Sedge violet\", \"open_practice_questions\": []}\n```",
        "The use of < and {",
        "{",
        "<cou"
      })
  void passesOrdinaryTextUnchangedOneCharacterAtATime(String text) {
    var filter = new TutorReplyFilter();
    var received = new StringBuilder();
    for (int i = 0; i < text.length(); i++) {
      var part = filter.append(text.substring(i, i + 1));
      assertThat(part.artifact()).isFalse();
      received.append(part.text());
    }
    var last = filter.finish();
    assertThat(last.artifact()).isFalse();
    received.append(last.text());
    assertThat(received.toString()).isEqualTo(text);
    assertThat(TutorReplyFilter.containsArtifact(text)).isFalse();
  }
}
