package io.github.samarthshubham.tutor.mastery.web;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import io.github.samarthshubham.tutor.identity.api.CurrentUser;
import io.github.samarthshubham.tutor.identity.api.CurrentUserProvider;
import io.github.samarthshubham.tutor.identity.api.Role;
import io.github.samarthshubham.tutor.mastery.service.CourseProgress;
import io.github.samarthshubham.tutor.mastery.service.ProgressService;
import io.github.samarthshubham.tutor.mastery.service.StudentProgress;
import io.github.samarthshubham.tutor.support.AuthorizationMatrix;
import io.github.samarthshubham.tutor.support.TestJwt;
import io.github.samarthshubham.tutor.support.WebSliceTest;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebSliceTest(ProgressController.class)
class ProgressControllerTest {
  @Autowired MockMvc mvc;
  @Autowired CurrentUserProvider currentUser;
  @MockitoBean ProgressService progress;

  private final UUID student = UUID.randomUUID();
  private final UUID course = UUID.randomUUID();
  private final CurrentUser caller =
      new CurrentUser(student, "kc", Role.STUDENT, UUID.randomUUID());

  @BeforeEach
  void stubUser() {
    when(currentUser.currentUser()).thenReturn(caller);
  }

  @Test
  void allowsAllAuthenticatedRolesToRequestStudentProgress() {
    new AuthorizationMatrix(mvc, () -> get(studentPath()).param("courseId", course.toString()))
        .expect(200, Role.values())
        .verify(401);
  }

  @Test
  void limitsClassProgressToTeachersAndAdmins() {
    new AuthorizationMatrix(mvc, () -> get("/api/courses/" + course + "/progress"))
        .expect(200, Role.TEACHER, Role.ADMIN)
        .expect(403, Role.STUDENT, Role.PARENT, Role.TUTOR)
        .verify(401);
  }

  @Test
  void returnsBothSummaryShapesAndRequiresTheStudentCourseParameter() throws Exception {
    when(progress.student(caller, student, course))
        .thenReturn(
            new StudentProgress(
                student, course, 0, 0, BigDecimal.ZERO, List.of(), List.of(), List.of()));
    when(progress.course(caller, course))
        .thenReturn(new CourseProgress(course, 0, List.of(), List.of()));
    mvc.perform(get(studentPath()).with(TestJwt.as(Role.STUDENT)))
        .andExpect(status().isBadRequest());
    mvc.perform(
            get(studentPath()).param("courseId", course.toString()).with(TestJwt.as(Role.STUDENT)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.studentId").value(student.toString()))
        .andExpect(jsonPath("$.courseId").value(course.toString()))
        .andExpect(jsonPath("$.scoreByDay").isEmpty());
    mvc.perform(get("/api/courses/" + course + "/progress").with(TestJwt.as(Role.TEACHER)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.courseId").value(course.toString()))
        .andExpect(jsonPath("$.studentSummaries").isEmpty());
  }

  private String studentPath() {
    return "/api/students/" + student + "/progress";
  }
}
