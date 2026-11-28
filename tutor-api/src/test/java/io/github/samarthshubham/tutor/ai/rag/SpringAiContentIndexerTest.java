package io.github.samarthshubham.tutor.ai.rag;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import io.github.samarthshubham.tutor.ai.api.AiFeature;
import io.github.samarthshubham.tutor.ai.api.InvalidModelOutputException;
import io.github.samarthshubham.tutor.ai.api.LessonContent;
import io.github.samarthshubham.tutor.ai.log.AiCallLogger;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.ai.embedding.EmbeddingModel;

class SpringAiContentIndexerTest {

  private final EmbeddingModel embedding = mock(EmbeddingModel.class);
  private final AiCallLogger logger = mock(AiCallLogger.class);
  private final LessonVectorWriter vectors = mock(LessonVectorWriter.class);
  private final SpringAiContentIndexer indexer =
      new SpringAiContentIndexer(new MarkdownChunker(100), embedding, logger, vectors);

  @BeforeEach
  void recordTheBatchCall() {
    when(logger.recordEmbedding(eq(AiFeature.INDEXING), isNull(), any()))
        .thenAnswer(call -> call.<Supplier<?>>getArgument(2).get());
  }

  @Test
  void recordsOneBatchAndOnlyReplacesVectorsAfterTheBatchSucceeds() {
    LessonContent lesson = lesson("Light powers photosynthesis.");
    List<String> chunks = List.of(lesson.bodyMarkdown());
    float[] vector = new float[768];
    vector[0] = 1;
    List<float[]> batch = List.of(vector);
    when(embedding.embed(chunks)).thenReturn(batch);

    assertThat(indexer.index(lesson).chunkCount()).isEqualTo(1);

    verify(logger).recordEmbedding(eq(AiFeature.INDEXING), isNull(), any());
    verify(vectors).replace(lesson, chunks, batch);
    indexer.remove(lesson.lessonId());
    verify(vectors).remove(lesson.lessonId());
  }

  @Test
  void rejectsUnexpectedEmbeddingsWithoutReplacingRows() {
    LessonContent lesson = lesson("Cells");
    List<String> chunks = List.of("Cells");
    float[] nonFinite = new float[768];
    nonFinite[0] = Float.NaN;
    when(embedding.embed(chunks))
        .thenReturn(List.of())
        .thenReturn(List.of(new float[1]))
        .thenReturn(List.of(new float[768]))
        .thenReturn(List.of(nonFinite));

    for (int i = 0; i < 4; i++) {
      assertThatThrownBy(() -> indexer.index(lesson))
          .isInstanceOf(InvalidModelOutputException.class);
    }
    verifyNoInteractions(vectors);
  }

  @Test
  void whitespaceOnlyContentRemovesPriorRowsWithoutSendingAnEmptyBatch() {
    LessonContent lesson = lesson("  ");
    assertThat(indexer.index(lesson).chunkCount()).isZero();
    verify(vectors).replace(lesson, List.of(), List.of());
    verifyNoInteractions(embedding);
  }

  private static LessonContent lesson(String body) {
    return new LessonContent(
        UUID.randomUUID(), 1, "Cells", UUID.randomUUID(), UUID.randomUUID(), body);
  }
}
