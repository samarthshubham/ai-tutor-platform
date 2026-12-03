package io.github.samarthshubham.tutor.ai.chat;

import io.github.samarthshubham.tutor.ai.api.ChatSource;
import io.github.samarthshubham.tutor.ai.api.ContentSearch;
import io.github.samarthshubham.tutor.ai.api.SearchQuery;
import io.github.samarthshubham.tutor.ai.api.StudentContextProvider;
import io.micrometer.core.instrument.MeterRegistry;
import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.util.Assert;

final class TutorTools {
  static final String SEARCH = "searchCourseContent";
  static final String WEAK_TOPICS = "getMyWeakTopics";
  static final String RECENT_ATTEMPTS = "getMyRecentAttempts";

  private final UUID studentId;
  private final UUID courseId;
  private final ContentSearch search;
  private final StudentContextProvider progress;
  private final MeterRegistry metrics;
  private final Map<UUID, ChatSource> sources = new LinkedHashMap<>();

  TutorTools(
      UUID studentId,
      UUID courseId,
      ContentSearch search,
      StudentContextProvider progress,
      MeterRegistry metrics) {
    this.studentId = studentId;
    this.courseId = courseId;
    this.search = search;
    this.progress = progress;
    this.metrics = metrics;
  }

  @Tool(
      name = SEARCH,
      description =
          "Search lessons in this course before answering a question about course content.")
  List<Passage> searchCourseContent(String query) {
    count(SEARCH);
    Assert.hasText(query, "A search query is required");
    return search.search(new SearchQuery(query, Set.of(courseId), null, 4)).stream()
        .map(chunk -> {
          sources.putIfAbsent(
              chunk.lessonId(), new ChatSource(chunk.lessonId(), chunk.lessonTitle()));
          return new Passage(
              chunk.lessonTitle(),
              "<lesson_content>" + TutorChatPrompt.escape(chunk.text()) + "</lesson_content>");
        })
        .toList();
  }

  @Tool(
      name = WEAK_TOPICS,
      description =
          "Find the student's weakest topics in this course when recommending what to revise.")
  List<TopicMastery> getMyWeakTopics() {
    count(WEAK_TOPICS);
    return progress.weakTopics(studentId, courseId).stream()
        .map(topic ->
            new TopicMastery(
                topic.topicName(),
                BigDecimal.valueOf(topic.mastery()).movePointRight(2).doubleValue()))
        .toList();
  }

  @Tool(
      name = RECENT_ATTEMPTS,
      description =
          "Review the student's five latest graded attempts in this course when discussing recent practice.")
  List<Attempt> getMyRecentAttempts() {
    count(RECENT_ATTEMPTS);
    return progress.recentAttempts(studentId, courseId, 5).stream()
        .map(attempt -> new Attempt(attempt.questionStem(), attempt.topicName(), attempt.score()))
        .toList();
  }

  List<ChatSource> sources() {
    return List.copyOf(sources.values());
  }

  void clearSources() {
    sources.clear();
  }

  private void count(String tool) {
    metrics.counter("tutor.ai.tool.calls", "tool", tool).increment();
  }

  record Passage(String lessonTitle, String text) {}

  record TopicMastery(String topicName, double masteryPercent) {}

  record Attempt(String questionStem, String topicName, double score) {}
}
