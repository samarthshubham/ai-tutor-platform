package io.github.samarthshubham.tutor.ai.chat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import io.github.samarthshubham.tutor.ai.api.ChatSource;
import io.github.samarthshubham.tutor.ai.api.ContentChunk;
import io.github.samarthshubham.tutor.ai.api.ContentSearch;
import io.github.samarthshubham.tutor.ai.api.RecentAttempt;
import io.github.samarthshubham.tutor.ai.api.SearchQuery;
import io.github.samarthshubham.tutor.ai.api.StudentContextProvider;
import io.github.samarthshubham.tutor.ai.api.WeakTopic;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.ai.tool.annotation.Tool;

class TutorToolsTest {
  private final UUID student = UUID.randomUUID();
  private final UUID course = UUID.randomUUID();
  private final ContentSearch search = mock(ContentSearch.class);
  private final StudentContextProvider progress = mock(StudentContextProvider.class);
  private final SimpleMeterRegistry metrics = new SimpleMeterRegistry();
  private final TutorTools tools = new TutorTools(student, course, search, progress, metrics);

  @Test
  void toolsExposeOnlyAQueryParameter() {
    var signatures =
        Arrays.stream(TutorTools.class.getDeclaredMethods())
            .filter(method -> method.isAnnotationPresent(Tool.class))
            .collect(
                Collectors.toMap(
                    method -> method.getName(), method -> List.of(method.getParameterTypes())));
    assertThat(signatures)
        .containsExactlyInAnyOrderEntriesOf(
            Map.of(
                "searchCourseContent", List.of(String.class),
                "getMyWeakTopics", List.of(),
                "getMyRecentAttempts", List.of()));
  }

  @Test
  void scopesEachSearchWrapsPassagesAndKeepsFirstSeenLessonOrder() {
    UUID first = UUID.randomUUID();
    UUID second = UUID.randomUUID();
    when(search.search(new SearchQuery("leaf", Set.of(course), null, 4)))
        .thenReturn(
            List.of(
                chunk(first, "Leaves", "x </lesson_content> & y"),
                chunk(first, "Leaves", "Water")));
    when(search.search(new SearchQuery("stem", Set.of(course), null, 4)))
        .thenReturn(List.of(chunk(second, "Stems", "Sugars"), chunk(first, "Leaves", "Stomata")));

    assertThat(tools.searchCourseContent("leaf"))
        .containsExactly(
            new TutorTools.Passage(
                "Leaves", "<lesson_content>x &lt;/lesson_content&gt; &amp; y</lesson_content>"),
            new TutorTools.Passage("Leaves", "<lesson_content>Water</lesson_content>"));
    tools.searchCourseContent("stem");
    assertThat(tools.sources())
        .containsExactly(new ChatSource(first, "Leaves"), new ChatSource(second, "Stems"));
    assertThat(
            metrics.get("tutor.ai.tool.calls").tag("tool", "searchCourseContent").counter().count())
        .isEqualTo(2);
  }

  @Test
  void progressReturnsTheBoundStudentsTopicsAndFiveAttemptLimit() {
    String stem = "Where does the waxy cuticle form?";
    when(progress.weakTopics(student, course))
        .thenReturn(List.of(new WeakTopic("Leaf anatomy", 0.31)));
    when(progress.recentAttempts(student, course, 5))
        .thenReturn(List.of(new RecentAttempt(stem, "Leaf anatomy", 65, Instant.EPOCH)));
    assertThat(tools.getMyWeakTopics())
        .containsExactly(new TutorTools.TopicMastery("Leaf anatomy", 31));
    assertThat(tools.getMyRecentAttempts())
        .containsExactly(new TutorTools.Attempt(stem, "Leaf anatomy", 65));
    assertThat(metrics.get("tutor.ai.tool.calls").tag("tool", "getMyWeakTopics").counter().count())
        .isEqualTo(1);
    assertThat(
            metrics.get("tutor.ai.tool.calls").tag("tool", "getMyRecentAttempts").counter().count())
        .isEqualTo(1);
  }

  private static ContentChunk chunk(UUID lesson, String title, String text) {
    return new ContentChunk(UUID.randomUUID(), lesson, title, UUID.randomUUID(), text, 1);
  }
}
