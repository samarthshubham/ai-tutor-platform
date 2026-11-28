package io.github.samarthshubham.tutor.practice.service;

import io.github.samarthshubham.tutor.ai.api.QuestionStemEmbedder;
import io.github.samarthshubham.tutor.ai.api.QuestionType;
import io.github.samarthshubham.tutor.common.api.ConflictException;
import io.github.samarthshubham.tutor.common.api.NotFoundException;
import io.github.samarthshubham.tutor.common.api.PageResponse;
import io.github.samarthshubham.tutor.common.api.ValidationException;
import io.github.samarthshubham.tutor.course.api.CourseAccess;
import io.github.samarthshubham.tutor.course.api.CourseQuery;
import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.practice.domain.Question;
import io.github.samarthshubham.tutor.practice.domain.QuestionRepository;
import io.github.samarthshubham.tutor.practice.domain.QuestionSource;
import io.github.samarthshubham.tutor.practice.domain.QuestionStatus;
import java.util.LinkedHashMap;
import java.util.Set;
import java.util.UUID;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class QuestionService {

  private final QuestionRepository questions;
  private final QuestionStore store;
  private final CourseAccess access;
  private final CourseQuery courses;
  private final QuestionStemEmbedder embedder;

  QuestionService(
      QuestionRepository questions,
      QuestionStore store,
      CourseAccess access,
      CourseQuery courses,
      QuestionStemEmbedder embedder) {
    this.questions = questions;
    this.store = store;
    this.access = access;
    this.courses = courses;
    this.embedder = embedder;
  }

  public QuestionView create(CurrentUser user, QuestionContent input) {
    var fields = new LinkedHashMap<String, String>();
    if (input.courseId() == null) {
      fields.put("courseId", "must not be null");
    }
    if (input.topicId() == null) {
      fields.put("topicId", "must not be null");
    }
    if (!fields.isEmpty()) {
      throw new ValidationException("Request is not valid", fields);
    }
    store.checkCreation(user, input.courseId(), input.topicId(), input.lessonId());
    var content = input.validated();
    return store.create(user, input, content, embedder.embed(user.id(), content.stem()));
  }

  public QuestionView edit(CurrentUser user, UUID id, QuestionContent input) {
    var snapshot = store.editable(user, id, input);
    var content = input.validated();
    float[] embedding =
        content.stem().equals(snapshot.stem()) ? null : embedder.embed(user.id(), content.stem());
    try {
      return store.edit(user, id, snapshot, input.difficulty(), content, embedding);
    } catch (OptimisticLockingFailureException e) {
      throw new ConflictException("The question changed. Reload it before editing.");
    }
  }

  public QuestionView review(CurrentUser user, UUID id, QuestionStatus next, String reason) {
    try {
      return store.review(user, id, next, reason);
    } catch (OptimisticLockingFailureException e) {
      throw new ConflictException("The question changed. Reload it before reviewing.");
    }
  }

  @Transactional(readOnly = true)
  public QuestionView get(CurrentUser user, UUID id) {
    var question =
        questions
            .findById(id)
            .filter(found -> access.canSeeCourse(user, found.getCourseId()))
            .orElseThrow(() -> new NotFoundException("Question not found"));
    return QuestionView.from(question);
  }

  @Transactional(readOnly = true)
  public PageResponse<QuestionView> list(
      CurrentUser user,
      UUID courseId,
      UUID topicId,
      QuestionStatus status,
      QuestionType type,
      QuestionSource source,
      UUID generationJobId,
      int page,
      int size) {
    var pageable =
        PageRequest.of(page, size, Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")));
    Set<UUID> visibleCourses;
    if (courseId == null) {
      visibleCourses = courses.visibleCourseIds(user);
    } else {
      access.requireCourseAccess(user, courseId);
      visibleCourses = Set.of(courseId);
    }
    if (visibleCourses.isEmpty()) {
      return PageResponse.from(Page.empty(pageable));
    }
    Specification<Question> visible = (root, query, cb) -> root.get("courseId").in(visibleCourses);
    var spec =
        Specification.allOf(
            visible,
            matching("topicId", topicId),
            matching("status", status),
            matching("type", type),
            matching("source", source),
            matching("generationJobId", generationJobId));
    return PageResponse.from(questions.findAll(spec, pageable).map(QuestionView::from));
  }

  private static Specification<Question> matching(String field, Object value) {
    return value == null
        ? Specification.unrestricted()
        : (root, query, cb) -> cb.equal(root.get(field), value);
  }
}
