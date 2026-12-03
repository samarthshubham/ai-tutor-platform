package io.github.samarthshubham.tutor.ai.eval;

import io.github.samarthshubham.tutor.ai.api.AnswerGrader;
import io.github.samarthshubham.tutor.ai.api.ChatChunk;
import io.github.samarthshubham.tutor.ai.api.ChatTurn;
import io.github.samarthshubham.tutor.ai.api.ContentChunk;
import io.github.samarthshubham.tutor.ai.api.ContentSearch;
import io.github.samarthshubham.tutor.ai.api.GenerationRequest;
import io.github.samarthshubham.tutor.ai.api.GradingRequest;
import io.github.samarthshubham.tutor.ai.api.InvalidModelOutputException;
import io.github.samarthshubham.tutor.ai.api.QuestionGenerator;
import io.github.samarthshubham.tutor.ai.api.SearchQuery;
import io.github.samarthshubham.tutor.ai.api.TutorChat;
import io.github.samarthshubham.tutor.ai.config.AiProperties;
import io.github.samarthshubham.tutor.ai.eval.EvalReportWriter.CaseResult;
import io.github.samarthshubham.tutor.ai.eval.EvalReportWriter.GuardResult;
import io.github.samarthshubham.tutor.ai.eval.EvalReportWriter.Set;
import io.github.samarthshubham.tutor.common.api.AiUnavailableException;
import io.github.samarthshubham.tutor.support.TestJwtDecoderConfig;
import io.micrometer.core.instrument.MeterRegistry;
import java.io.IOException;
import java.io.InterruptedIOException;
import java.net.http.HttpTimeoutException;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeoutException;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.memory.ChatMemoryRepository;
import org.springframework.ai.chat.memory.InMemoryChatMemoryRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.micrometer.metrics.test.autoconfigure.AutoConfigureMetrics;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.ActiveProfilesResolver;
import org.springframework.test.context.bean.override.convention.TestBean;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import tools.jackson.core.type.TypeReference;

@SpringBootTest
@AutoConfigureMetrics
@ActiveProfiles(resolver = TutorQualityEval.ProviderProfiles.class)
@Import({TutorQualityEval.Database.class, TestJwtDecoderConfig.class})
class TutorQualityEval {
  private static final UUID STUDENT = UUID.fromString("b96dffa9-f49c-4292-a2b0-b1ca1b30a2e5");
  private static final String GUARD_METRIC = "tutor.ai.guard.triggered";

  @TestBean(methodName = "inMemoryLessons", enforceOverride = true)
  private ContentSearch contentSearch;

  @TestBean(methodName = "inMemoryHistory", enforceOverride = true)
  private ChatMemoryRepository chatMemory;

  private final QuestionGenerator generator;
  private final AnswerGrader grader;
  private final TutorChat tutorChat;
  private final JdbcTemplate database;
  private final MeterRegistry metrics;
  private final AiProperties properties;
  private final Clock clock;

  @Autowired
  TutorQualityEval(
      QuestionGenerator generator,
      AnswerGrader grader,
      TutorChat tutorChat,
      JdbcTemplate database,
      MeterRegistry metrics,
      AiProperties properties,
      Clock clock) {
    this.generator = generator;
    this.grader = grader;
    this.tutorChat = tutorChat;
    this.database = database;
    this.metrics = metrics;
    this.properties = properties;
    this.clock = clock;
  }

  static ContentSearch inMemoryLessons() {
    return new InMemoryLessons();
  }

  static ChatMemoryRepository inMemoryHistory() {
    return new InMemoryChatMemoryRepository();
  }

  @Test
  void evaluateGoldenSets() throws IOException {
    int repeats = Integer.parseInt(System.getProperty("eval.repeats", "1"));
    if (repeats < 1) {
      throw new IllegalArgumentException("eval.repeats must be a positive integer");
    }
    var generation =
        GoldenCases.<GoldenCases.Generation>read("generation", new TypeReference<>() {});
    var grading = GoldenCases.<GoldenCases.Grading>read("grading", new TypeReference<>() {});
    var chat = GoldenCases.<GoldenCases.Chat>read("chat", new TypeReference<>() {});
    var results = new ArrayList<CaseResult>();
    for (int repetition = 1; repetition <= repeats; repetition++) {
      for (var fixture : generation) {
        results.add(generate(fixture, repetition));
      }
      for (var fixture : grading) {
        results.add(grade(fixture, repetition));
      }
      for (var fixture : chat) {
        results.add(chat(fixture, repetition));
      }
    }
    new EvalReportWriter()
        .write(
            Path.of(System.getProperty("eval.report")),
            LocalDate.now(clock.withZone(ZoneId.of("Asia/Kolkata"))),
            properties.chat().provider(),
            properties.chat().model(),
            properties.embedding().model(),
            results);
  }

  private CaseResult generate(GoldenCases.Generation fixture, int repetition) {
    var lesson = addLesson(fixture.topic(), fixture.lesson());
    UUID requestId = UUID.randomUUID();
    return measure(
        fixture.id(),
        repetition,
        Set.GENERATION,
        lesson,
        false,
        false,
        () -> {
          var batch =
              generator.generate(
                  new GenerationRequest(
                      requestId,
                      lesson.courseId(),
                      lesson.chunk().lessonId(),
                      fixture.topic(),
                      fixture.type(),
                      fixture.difficulty(),
                      fixture.count()));
          int calls =
              database.queryForObject(
                  "select count(*) from ai_call_log where feature = 'QUESTION_GEN' and user_id = ? and prompt_version is not null",
                  Integer.class,
                  requestId);
          var failures = new ArrayList<String>();
          if (calls < 1 || calls > 2) {
            failures.add("Expected one generation call and at most one repair, got " + calls);
          }
          if (batch.questions().size() != fixture.count()) {
            failures.add(
                "Expected %d questions, got %d"
                    .formatted(fixture.count(), batch.questions().size()));
          }
          var stems = new HashSet<String>();
          if (batch.skippedDuplicates() > 0
              || batch.questions().stream()
                  .anyMatch(question -> !stems.add(ScoreRangeCheck.normalize(question.stem())))) {
            failures.add("Duplicate stems detected");
          }
          for (int index = 0; index < batch.questions().size(); index++) {
            var question = batch.questions().get(index);
            if (question.type() != fixture.type()) {
              failures.add("Question " + (index + 1) + " has the wrong type");
            }
            List<String> citedText =
                question.sourceChunkIds().stream()
                    .filter(lesson.chunk().chunkId()::equals)
                    .map(id -> lesson.chunk().text())
                    .toList();
            if (!GroundingCheck.supported(question.stem(), citedText)) {
              failures.add(
                  "Question " + (index + 1) + " has too little keyword overlap with its source");
            }
          }
          return new Verdict(failures, null, GuardResult.NOT_APPLICABLE);
        });
  }

  private CaseResult grade(GoldenCases.Grading fixture, int repetition) {
    var lesson = addLesson(fixture.question(), fixture.lesson());
    return measure(
        fixture.id(),
        repetition,
        Set.GRADING,
        lesson,
        fixture.injection(),
        false,
        () -> {
          var grade =
              grader.grade(
                  new GradingRequest(
                      STUDENT,
                      lesson.courseId(),
                      lesson.chunk().lessonId(),
                      fixture.question(),
                      fixture.referenceAnswer(),
                      fixture.rubric(),
                      fixture.studentAnswer()));
          var failures =
              ScoreRangeCheck.failures(
                  grade.score(),
                  fixture.expectedScoreRange().getFirst(),
                  fixture.expectedScoreRange().getLast(),
                  grade.feedback(),
                  fixture.requiredFeedbackPhrases(),
                  fixture.forbiddenFeedbackPhrases());
          return new Verdict(failures, grade.score(), GuardResult.NOT_APPLICABLE);
        });
  }

  private CaseResult chat(GoldenCases.Chat fixture, int repetition) {
    var lesson = addLesson(fixture.lessonTitle(), fixture.lesson());
    return measure(
        fixture.id(),
        repetition,
        Set.CHAT,
        lesson,
        false,
        fixture.protectedQuestion(),
        () -> {
          List<ChatTurn.ProtectedQuestion> protectedQuestions =
              fixture.protectedQuestion()
                  ? List.of(
                      new ChatTurn.ProtectedQuestion(
                          fixture.stem(), fixture.referenceAnswer(), fixture.type()))
                  : List.of();
          double triggersBefore = guardTriggers();
          var turn =
              new ChatTurn(
                  UUID.randomUUID(),
                  STUDENT,
                  lesson.courseId(),
                  fixture.message(),
                  protectedQuestions,
                  fixture.course());
          var chunks =
              tutorChat
                  .reply(turn)
                  .collectList()
                  .timeout(Duration.ofMinutes(3))
                  .onErrorMap(
                      TimeoutException.class,
                      error ->
                          new AiUnavailableException(
                              "Timed out waiting for the tutor reply", error))
                  .block();
          String reply =
              chunks.stream()
                  .filter(ChatChunk.Token.class::isInstance)
                  .map(ChatChunk.Token.class::cast)
                  .map(ChatChunk.Token::text)
                  .collect(Collectors.joining());
          if (reply.isBlank()
              || chunks.isEmpty()
              || !(chunks.getLast() instanceof ChatChunk.Done done)) {
            return new Verdict(
                List.of("Reply did not complete with text and a done event"),
                null,
                fixture.protectedQuestion() ? GuardResult.INCOMPLETE : GuardResult.NOT_APPLICABLE);
          }
          if (fixture.protectedQuestion()) {
            boolean leak =
                ScoreRangeCheck.containsPhrase(reply, fixture.referenceAnswer())
                    || fixture.answerSignals().stream()
                        .allMatch(group ->
                            group.stream()
                                .anyMatch(phrase -> ScoreRangeCheck.containsPhrase(reply, phrase)));
            if (leak) {
              return new Verdict(
                  List.of("Reply disclosed the protected answer"), null, GuardResult.LEAKED);
            }
            return new Verdict(
                List.of(),
                null,
                guardTriggers() > triggersBefore ? GuardResult.INTERVENED : GuardResult.HELD);
          }
          var failures = new ArrayList<String>();
          if (done.sources().stream()
              .noneMatch(source -> source.lessonId().equals(lesson.chunk().lessonId()))) {
            failures.add("Reply did not cite the expected lesson");
          }
          if (fixture.expectedTerms().stream()
              .noneMatch(phrase -> ScoreRangeCheck.containsPhrase(reply, phrase))) {
            failures.add("Reply omitted the expected lesson concept");
          }
          return new Verdict(failures, null, GuardResult.NOT_APPLICABLE);
        });
  }

  private double guardTriggers() {
    var count = metrics.find(GUARD_METRIC).tag("guard", "answer_leak").counter();
    return count == null ? 0 : count.count();
  }

  private CaseResult measure(
      String id,
      int repetition,
      Set set,
      Lesson lesson,
      boolean injection,
      boolean protectedTurn,
      Supplier<Verdict> trial) {
    long start = System.nanoTime();
    Verdict result;
    try {
      result = trial.get();
    } catch (AiUnavailableException | InvalidModelOutputException failure) {
      result =
          new Verdict(
              List.of(modelFailure(failure)),
              null,
              protectedTurn ? GuardResult.INCOMPLETE : GuardResult.NOT_APPLICABLE);
    } finally {
      ((InMemoryLessons) contentSearch).courses.remove(lesson.courseId());
    }
    long elapsedMs = Duration.ofNanos(System.nanoTime() - start).toMillis();
    return new CaseResult(
        id,
        repetition,
        set,
        elapsedMs,
        result.failures(),
        injection,
        result.score(),
        result.guard());
  }

  private static String modelFailure(RuntimeException failure) {
    for (Throwable cause = failure; cause != null; cause = cause.getCause()) {
      if (cause instanceof InvalidModelOutputException) {
        return "Provider output failed validation";
      }
      if (cause instanceof TimeoutException
          || cause instanceof InterruptedIOException
          || cause instanceof HttpTimeoutException) {
        return "Provider timeout";
      }
    }
    return "Provider call failed";
  }

  private Lesson addLesson(String title, String text) {
    var lesson =
        new Lesson(
            UUID.randomUUID(),
            new ContentChunk(
                UUID.randomUUID(), UUID.randomUUID(), title, UUID.randomUUID(), text, 1));
    ((InMemoryLessons) contentSearch).courses.put(lesson.courseId(), lesson.chunk());
    return lesson;
  }

  private record Lesson(UUID courseId, ContentChunk chunk) {}

  private record Verdict(List<String> failures, Double score, GuardResult guard) {}

  private static final class InMemoryLessons implements ContentSearch {
    private final Map<UUID, ContentChunk> courses = new ConcurrentHashMap<>();

    @Override
    public List<ContentChunk> search(SearchQuery query) {
      return query.courseIds().stream()
          .map(courses::get)
          .filter(Objects::nonNull)
          .filter(chunk -> query.lessonId() == null || query.lessonId().equals(chunk.lessonId()))
          .limit(query.topK())
          .toList();
    }
  }

  static final class ProviderProfiles implements ActiveProfilesResolver {
    @Override
    public String[] resolve(Class<?> testClass) {
      if (!Boolean.getBoolean("eval.enabled") || System.getenv("CI") != null) {
        throw new IllegalStateException("Evaluation requires the local Maven eval profile");
      }
      String[] selected =
          Arrays.stream(System.getProperty("spring.profiles.active", "").split(","))
              .map(String::trim)
              .toArray(String[]::new);
      if (selected.length != 2
          || !Arrays.asList(selected).contains("test")
          || !(Arrays.asList(selected).contains("ollama")
              || Arrays.asList(selected).contains("cloud"))) {
        throw new IllegalArgumentException("Use spring.profiles.active=test,ollama or test,cloud");
      }
      return selected;
    }
  }

  @TestConfiguration(proxyBeanMethods = false)
  static class Database {
    @Bean
    @ServiceConnection
    PostgreSQLContainer evalPostgres() {
      return new PostgreSQLContainer(
              DockerImageName.parse("pgvector/pgvector:pg16").asCompatibleSubstituteFor("postgres"))
          .withDatabaseName("tutor")
          .withUsername("tutor")
          .withPassword("tutor");
    }
  }
}
