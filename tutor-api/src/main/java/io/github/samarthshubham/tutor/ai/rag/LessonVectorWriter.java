package io.github.samarthshubham.tutor.ai.rag;

import io.github.samarthshubham.tutor.ai.api.LessonContent;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

@Component
public class LessonVectorWriter {

  private final JdbcTemplate jdbc;
  private final JsonMapper json;

  public LessonVectorWriter(JdbcTemplate jdbc, JsonMapper json) {
    this.jdbc = jdbc;
    this.json = json;
  }

  @Transactional
  public void replace(LessonContent lesson, List<String> texts, List<float[]> embeddings) {
    remove(lesson.lessonId());
    jdbc.batchUpdate(
        "insert into vector_store (id, content, metadata, embedding)"
            + " values (?, ?, cast(? as json), cast(? as vector))",
        IntStream.range(0, texts.size())
            .mapToObj(i ->
                new Object[] {
                  UUID.randomUUID(),
                  texts.get(i),
                  metadata(lesson, i),
                  Arrays.toString(embeddings.get(i))
                })
            .toList());
  }

  public void remove(UUID lessonId) {
    jdbc.update("delete from vector_store where metadata ->> 'lessonId' = ?", lessonId.toString());
  }

  private String metadata(LessonContent lesson, int index) {
    return json.writeValueAsString(
        Map.of(
            "lessonId", lesson.lessonId().toString(),
            "lessonVersion", lesson.version(),
            "lessonTitle", lesson.title(),
            "courseId", lesson.courseId().toString(),
            "topicId", lesson.topicId().toString(),
            "chunkIndex", index));
  }
}
