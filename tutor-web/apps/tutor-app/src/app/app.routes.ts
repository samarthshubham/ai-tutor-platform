import { Route } from '@angular/router';
import { ROLES } from '@tutor-web/api';
import { roleGuard } from '@tutor-web/auth';
import { homeRedirectGuard } from './home-redirect.guard';

export const appRoutes: Route[] = [
  {
    path: '',
    pathMatch: 'full',
    canActivate: [homeRedirectGuard],
    children: [],
  },
  {
    path: 'home',
    title: 'Home · AI Tutor',
    canActivate: [roleGuard(...ROLES)],
    loadComponent: () => import('./features/home/home').then((m) => m.Home),
  },
  {
    path: 'forbidden',
    title: 'No access · AI Tutor',
    canActivate: [roleGuard(...ROLES)],
    loadComponent: () =>
      import('./features/forbidden/forbidden').then((m) => m.Forbidden),
  },
  {
    path: 'admin/ai-usage',
    title: 'AI usage · AI Tutor',
    canActivate: [roleGuard('ADMIN')],
    loadComponent: () =>
      import('./features/admin-ai-usage/admin-ai-usage').then(
        (m) => m.AdminAiUsage,
      ),
  },
  {
    path: 'admin/users',
    title: 'Users · AI Tutor',
    canActivate: [roleGuard('ADMIN')],
    loadComponent: () =>
      import('./features/admin-users/admin-users').then((m) => m.AdminUsers),
  },
  {
    path: 'courses',
    title: 'Courses · AI Tutor',
    canActivate: [roleGuard('ADMIN', 'TEACHER', 'STUDENT')],
    loadComponent: () =>
      import('./features/courses/course-list').then((m) => m.CourseList),
  },
  {
    path: 'courses/:courseId/lessons/new',
    title: 'New lesson · AI Tutor',
    canActivate: [roleGuard('TEACHER')],
    loadChildren: () =>
      import('./features/lessons/lesson-editor.routes').then(
        (m) => m.lessonEditorRoutes,
      ),
  },
  {
    path: 'courses/:courseId/progress',
    title: 'Class progress · AI Tutor',
    canActivate: [roleGuard('TEACHER', 'ADMIN')],
    loadComponent: () =>
      import('./features/progress/class-progress-page').then(
        (m) => m.ClassProgressPage,
      ),
  },
  {
    path: 'courses/:courseId',
    title: 'Course · AI Tutor',
    canActivate: [roleGuard('ADMIN', 'TEACHER', 'STUDENT')],
    loadComponent: () =>
      import('./features/courses/course-detail').then((m) => m.CourseDetail),
  },
  {
    path: 'lessons/:lessonId/edit',
    title: 'Edit lesson · AI Tutor',
    canActivate: [roleGuard('TEACHER')],
    loadChildren: () =>
      import('./features/lessons/lesson-editor.routes').then(
        (m) => m.lessonEditorRoutes,
      ),
  },
  {
    path: 'lessons/:lessonId',
    title: 'Lesson · AI Tutor',
    canActivate: [roleGuard(...ROLES)],
    loadComponent: () =>
      import('./features/lessons/lesson-reader').then((m) => m.LessonReader),
  },
  {
    path: 'admin/review',
    title: 'Lesson review · AI Tutor',
    canActivate: [roleGuard('ADMIN')],
    loadComponent: () =>
      import('./features/admin-review/admin-review').then((m) => m.AdminReview),
  },
  {
    path: 'questions/generate',
    title: 'Generate questions · AI Tutor',
    canActivate: [roleGuard('TEACHER')],
    loadComponent: () =>
      import('./features/question-generate/question-generate').then(
        (m) => m.QuestionGenerate,
      ),
  },
  {
    path: 'questions',
    title: 'Question bank · AI Tutor',
    canActivate: [roleGuard('TEACHER', 'TUTOR')],
    loadComponent: () =>
      import('./features/questions/question-bank').then((m) => m.QuestionBank),
  },
  {
    path: 'practice',
    loadChildren: () =>
      import('./features/practice/practice.routes').then(
        (m) => m.practiceRoutes,
      ),
  },
  {
    path: 'progress',
    title: 'Progress · AI Tutor',
    canActivate: [roleGuard('STUDENT')],
    loadComponent: () =>
      import('./features/progress/progress-page').then((m) => m.ProgressPage),
  },
  {
    path: 'students',
    title: 'Students · AI Tutor',
    canActivate: [roleGuard('TUTOR', 'PARENT')],
    loadComponent: () =>
      import('./features/students/student-list').then((m) => m.StudentList),
  },
  {
    path: 'students/:studentId',
    title: 'Student progress · AI Tutor',
    canActivate: [roleGuard('TUTOR', 'PARENT', 'TEACHER')],
    loadComponent: () =>
      import('./features/students/student-page').then((m) => m.StudentPage),
  },
  {
    path: 'class-progress',
    title: 'Class progress · AI Tutor',
    canActivate: [roleGuard('TEACHER', 'ADMIN')],
    loadComponent: () =>
      import('./features/progress/class-progress-page').then(
        (m) => m.ClassProgressPage,
      ),
  },
  {
    path: 'chat',
    title: 'Tutor chat · AI Tutor',
    canActivate: [roleGuard('STUDENT')],
    loadComponent: () =>
      import('./features/chat/chat-page').then((m) => m.ChatPage),
    children: [{ path: ':conversationId', children: [] }],
  },
  {
    path: 'notifications',
    title: 'Notifications · AI Tutor',
    canActivate: [roleGuard(...ROLES)],
    loadComponent: () =>
      import('./features/notifications/notifications-page').then(
        (m) => m.NotificationsPage,
      ),
  },
  { path: '**', redirectTo: '' },
];
