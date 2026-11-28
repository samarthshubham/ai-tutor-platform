package io.github.samarthshubham.tutor.practice.service;

import io.github.samarthshubham.tutor.ai.api.ExistingQuestions;
import io.github.samarthshubham.tutor.course.api.CourseQuery;
import io.github.samarthshubham.tutor.course.api.TopicUsage;
import io.github.samarthshubham.tutor.practice.api.QuestionDetail;
import io.github.samarthshubham.tutor.practice.api.QuestionQuery;
import io.github.samarthshubham.tutor.practice.api.QuestionRef;
import io.github.samarthshubham.tutor.practice.domain.GenerationJobRepository;
import io.github.samarthshubham.tutor.practice.domain.QuestionRepository;
import io.github.samarthshubham.tutor.practice.domain.QuestionSource;
import io.github.samarthshubham.tutor.practice.domain.QuestionStatus;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

@Service
@Transactional(readOnly = true)
class QuestionQueries implements QuestionQuery, ExistingQuestions, TopicUsage {

  private final QuestionRepository questions;
  private final GenerationJobRepository jobs;
  private final CourseQuery courses;
  private final JsonMapper json;

  QuestionQueries(
      QuestionRepository questions,
      GenerationJobRepository jobs,
      CourseQuery courses,
      JsonMapper json) {
    this.questions = questions;
    this.jobs = jobs;
    this.courses = courses;
    this.json = json;
  }

  @Override
  public List<QuestionRef> approvedFor(UUID topicId) {
    return questions
        .findByTopicIdAndStatusOrderByCreatedAtAscIdAsc(topicId, QuestionStatus.APPROVED)
        .stream()
        .map(q -> new QuestionRef(q.getId(), q.getTopicId(), q.getType(), q.getDifficulty()))
        .toList();
  }

  @Override
  public Optional<QuestionDetail> find(UUID id) {
    return questions
        .findById(id)
        .map(q ->
            new QuestionDetail(
                q.getId(),
                q.getCourseId(),
                q.getTopicId(),
                q.getType(),
                q.getDifficulty(),
                q.getStem(),
                q.getOptions(),
                q.getCorrectOption(),
                q.getReferenceAnswer(),
                q.getRubric(),
                q.getSource() == QuestionSource.AI,
                q.getStatus() == QuestionStatus.APPROVED));
  }

  @Override
  public List<float[]> stemEmbeddings(UUID courseId, String topicName) {
    return courses.topicsOf(courseId).stream()
        .filter(topic -> topic.name().equals(topicName))
        .findFirst()
        .map(topic ->
            questions.stemEmbeddings(courseId, topic.id(), QuestionStatus.REJECTED).stream()
                .map(vector -> json.readValue(vector, float[].class))
                .toList())
        .orElseGet(List::of);
  }

  @Override
  public boolean isInUse(UUID topicId) {
    return questions.existsByTopicId(topicId) || jobs.existsByTopicId(topicId);
  }
}
