package io.github.samarthshubham.tutor.practice.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import io.github.samarthshubham.tutor.ai.api.RubricItem;
import io.github.samarthshubham.tutor.practice.domain.Attempt;
import io.github.samarthshubham.tutor.practice.domain.AttemptStatus;
import io.github.samarthshubham.tutor.practice.domain.PracticeMode;
import io.github.samarthshubham.tutor.practice.domain.PracticeSession;
import io.github.samarthshubham.tutor.practice.domain.Question;
import io.github.samarthshubham.tutor.practice.domain.SessionEntry;
import io.github.samarthshubham.tutor.practice.service.SessionViewMapper.Viewer;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

class SessionViewMapperTest {

  private final SessionViewMapper mapper =
      new SessionViewMapper(
          org.mockito.Mockito.mock(
              io.github.samarthshubham.tutor.identity.api.RelationshipQuery.class));
  private final JsonMapper json = JsonMapper.builder().findAndAddModules().build();

  @Test
  void studentDraftJsonOmitsAllProtectedProperties() {
    var question = questionJson(Viewer.STUDENT, AttemptStatus.DRAFT);

    assertThat(question.has("referenceAnswer")).isFalse();
    assertThat(question.has("rubric")).isFalse();
    assertThat(question.has("correctOption")).isFalse();
  }

  @Test
  void parentJsonShowsTheCorrectOptionOnlyAfterGrading() {
    var question = questionJson(Viewer.PARENT, AttemptStatus.GRADED);

    assertThat(question.has("referenceAnswer")).isFalse();
    assertThat(question.has("rubric")).isFalse();
    assertThat(question.get("correctOption").asInt()).isEqualTo(2);
  }

  @Test
  void staffJsonIncludesAnswerDetailsBeforeGrading() {
    var question = questionJson(Viewer.STAFF, AttemptStatus.DRAFT);

    assertThat(question.get("referenceAnswer").asString()).isEqualTo("A complete explanation");
    assertThat(question.get("rubric").get(0).get("maxPoints").asInt()).isEqualTo(2);
    assertThat(question.get("correctOption").asInt()).isEqualTo(2);
  }

  private JsonNode questionJson(Viewer viewer, AttemptStatus status) {
    var session =
        new PracticeSession(
            UUID.randomUUID(),
            UUID.randomUUID(),
            PracticeMode.SELF,
            "Practice",
            null,
            null,
            Instant.EPOCH);
    var question = mock(Question.class);
    when(question.getReferenceAnswer()).thenReturn("A complete explanation");
    when(question.getRubric()).thenReturn(List.of(new RubricItem("Explanation", 2)));
    when(question.getCorrectOption()).thenReturn(2);
    var attempt = mock(Attempt.class);
    when(attempt.getStatus()).thenReturn(status);
    var view =
        mapper.map(
            session, List.of(new SessionEntry(session.getId(), 1, question, attempt)), viewer);
    return json.valueToTree(view).path("items").path(0).path("question");
  }
}
