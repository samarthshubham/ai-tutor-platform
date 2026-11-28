package io.github.samarthshubham.tutor.ai.rag;

import io.github.samarthshubham.tutor.ai.api.AiFeature;
import io.github.samarthshubham.tutor.ai.api.ContentChunk;
import io.github.samarthshubham.tutor.ai.api.ContentSearch;
import io.github.samarthshubham.tutor.ai.api.SearchQuery;
import io.github.samarthshubham.tutor.ai.log.AiCallLogger;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.ai.vectorstore.filter.Filter;
import org.springframework.ai.vectorstore.filter.FilterExpressionBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class SpringAiContentSearch implements ContentSearch {

  private final VectorStore vectors;
  private final AiCallLogger calls;
  private final double minScore;

  public SpringAiContentSearch(
      VectorStore vectors,
      AiCallLogger calls,
      @Value("${tutor.ai.search.min-score:0.5}") double minScore) {
    this.vectors = vectors;
    this.calls = calls;
    this.minScore = minScore;
  }

  @Override
  public List<ContentChunk> search(SearchQuery query) {
    var request =
        SearchRequest.builder()
            .query(query.text())
            .topK(query.topK())
            .similarityThreshold(minScore)
            .filterExpression(filter(query))
            .build();
    return calls
        .recordEmbedding(AiFeature.SEARCH, null, () -> vectors.similaritySearch(request))
        .stream()
        .map(SpringAiContentSearch::chunk)
        .sorted(Comparator.comparingDouble(ContentChunk::score).reversed())
        .toList();
  }

  private static Filter.Expression filter(SearchQuery query) {
    var builder = new FilterExpressionBuilder();
    var courseIds = query.courseIds().stream().map(UUID::toString).toArray();
    var courses = builder.in("courseId", courseIds);
    return query.lessonId() == null
        ? courses.build()
        : builder.and(courses, builder.eq("lessonId", query.lessonId().toString())).build();
  }

  private static ContentChunk chunk(Document document) {
    var metadata = document.getMetadata();
    return new ContentChunk(
        UUID.fromString(document.getId()),
        UUID.fromString((String) metadata.get("lessonId")),
        (String) metadata.get("lessonTitle"),
        UUID.fromString((String) metadata.get("topicId")),
        document.getText(),
        document.getScore());
  }
}
