package io.github.samarthshubham.tutor.ai.rag;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import io.github.samarthshubham.tutor.ai.api.AiFeature;
import io.github.samarthshubham.tutor.ai.api.ContentChunk;
import io.github.samarthshubham.tutor.ai.api.SearchQuery;
import io.github.samarthshubham.tutor.ai.log.AiCallLogger;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.ai.vectorstore.filter.FilterExpressionBuilder;

class SpringAiContentSearchTest {

  private final VectorStore vectors = mock(VectorStore.class);
  private final AiCallLogger calls = mock(AiCallLogger.class);
  private final SpringAiContentSearch search = new SpringAiContentSearch(vectors, calls, 0.63);

  @Test
  void rejectsUnscopedQueriesBeforeCallingTheStoreOrLogger() {
    assertThatIllegalArgumentException()
        .isThrownBy(() -> search.search(new SearchQuery("leaves", Set.of(), null, 5)));
    assertThatIllegalArgumentException()
        .isThrownBy(() -> search.search(new SearchQuery("leaves", null, null, 5)));
    verifyNoInteractions(vectors, calls);
  }

  @Test
  void passesExactCourseAndLessonFiltersAndReturnsRankedChunks() {
    UUID course = UUID.randomUUID();
    UUID lesson = UUID.randomUUID();
    UUID topic = UUID.randomUUID();
    var stronger = document(lesson, topic, "leaves capture light", 0.91);
    var weaker = document(lesson, topic, "leaves contain chlorophyll", 0.73);
    when(vectors.similaritySearch(any(SearchRequest.class))).thenReturn(List.of(weaker, stronger));
    when(calls.recordEmbedding(eq(AiFeature.SEARCH), isNull(), any()))
        .thenAnswer(call -> call.<Supplier<?>>getArgument(2).get());

    var requestCourses = new HashSet<>(Set.of(course));
    var query = new SearchQuery("green leaves", requestCourses, lesson, 4);
    requestCourses.clear();
    assertThat(search.search(query))
        .containsExactly(
            new ContentChunk(
                UUID.fromString(stronger.getId()),
                lesson,
                "Plants",
                topic,
                stronger.getText(),
                0.91),
            new ContentChunk(
                UUID.fromString(weaker.getId()), lesson, "Plants", topic, weaker.getText(), 0.73));

    var request = ArgumentCaptor.forClass(SearchRequest.class);
    verify(vectors).similaritySearch(request.capture());
    var builder = new FilterExpressionBuilder();
    assertThat(request.getValue().getFilterExpression())
        .isEqualTo(
            builder
                .and(
                    builder.in("courseId", course.toString()),
                    builder.eq("lessonId", lesson.toString()))
                .build());
    assertThat(request.getValue().getQuery()).isEqualTo("green leaves");
    assertThat(request.getValue().getTopK()).isEqualTo(4);
    assertThat(request.getValue().getSimilarityThreshold()).isEqualTo(0.63);
    verify(calls).recordEmbedding(eq(AiFeature.SEARCH), isNull(), any());
  }

  private static Document document(UUID lesson, UUID topic, String text, double score) {
    return Document.builder()
        .id(UUID.randomUUID().toString())
        .text(text)
        .metadata(
            Map.of(
                "lessonId",
                lesson.toString(),
                "topicId",
                topic.toString(),
                "lessonTitle",
                "Plants"))
        .score(score)
        .build();
  }
}
