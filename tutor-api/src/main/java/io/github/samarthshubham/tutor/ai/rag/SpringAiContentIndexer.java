package io.github.samarthshubham.tutor.ai.rag;

import io.github.samarthshubham.tutor.ai.api.AiFeature;
import io.github.samarthshubham.tutor.ai.api.ContentIndexer;
import io.github.samarthshubham.tutor.ai.api.IndexResult;
import io.github.samarthshubham.tutor.ai.api.InvalidModelOutputException;
import io.github.samarthshubham.tutor.ai.api.LessonContent;
import io.github.samarthshubham.tutor.ai.log.AiCallLogger;
import java.util.List;
import java.util.UUID;
import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.stereotype.Component;

@Component
public class SpringAiContentIndexer implements ContentIndexer {

  private final MarkdownChunker chunker;
  private final EmbeddingModel embeddings;
  private final AiCallLogger calls;
  private final LessonVectorWriter vectors;

  public SpringAiContentIndexer(
      MarkdownChunker chunker,
      EmbeddingModel embeddings,
      AiCallLogger calls,
      LessonVectorWriter vectors) {
    this.chunker = chunker;
    this.embeddings = embeddings;
    this.calls = calls;
    this.vectors = vectors;
  }

  @Override
  public IndexResult index(LessonContent lesson) {
    List<String> chunks = chunker.split(lesson.bodyMarkdown());
    List<float[]> embedded = calls.recordEmbedding(AiFeature.INDEXING, null, () -> embed(chunks));
    vectors.replace(lesson, chunks, embedded);
    return new IndexResult(chunks.size());
  }

  @Override
  public void remove(UUID lessonId) {
    vectors.remove(lessonId);
  }

  private List<float[]> embed(List<String> chunks) {
    List<float[]> result = chunks.isEmpty() ? List.of() : embeddings.embed(chunks);
    if (result.size() != chunks.size() || result.stream().anyMatch(vector -> !isValid(vector))) {
      throw new InvalidModelOutputException("Unexpected lesson embedding");
    }
    return result;
  }

  private static boolean isValid(float[] vector) {
    if (vector == null || vector.length != 768) {
      return false;
    }
    boolean nonzero = false;
    for (float value : vector) {
      if (!Float.isFinite(value)) {
        return false;
      }
      nonzero |= value != 0;
    }
    return nonzero;
  }
}
