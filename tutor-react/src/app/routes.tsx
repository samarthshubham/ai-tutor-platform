import { Navigate, type RouteObject } from 'react-router';
import { ROLES, type Role } from '../api/models';
import { HomeRedirect } from '../auth/HomeRedirect';
import { RequireRole } from '../auth/RequireRole';
import { AppShell } from './AppShell';
import { PlannedPage } from './PlannedPage';
import { RouteError } from './RouteError';

interface PageRoute {
  path: string;
  title: string;
  roles: readonly Role[];
  lazy?: RouteObject['lazy'];
}

const pages: PageRoute[] = [
  {
    path: 'home',
    title: 'Home',
    roles: ROLES,
    lazy: () =>
      import('../features/home/HomePage').then((m) => ({
        Component: m.HomePage,
      })),
  },
  {
    path: 'forbidden',
    title: 'No access',
    roles: ROLES,
    lazy: () =>
      import('../features/forbidden/ForbiddenPage').then((m) => ({
        Component: m.ForbiddenPage,
      })),
  },
  {
    path: 'admin/ai-usage',
    title: 'AI usage',
    roles: ['ADMIN'],
    lazy: () =>
      import('../features/admin-ai-usage/AdminAiUsagePage').then((m) => ({
        Component: m.AdminAiUsagePage,
      })),
  },
  {
    path: 'admin/users',
    title: 'Users',
    roles: ['ADMIN'],
    lazy: () =>
      import('../features/admin-users/AdminUsersPage').then((m) => ({
        Component: m.AdminUsersPage,
      })),
  },
  {
    path: 'admin/review',
    title: 'Lesson review',
    roles: ['ADMIN'],
    lazy: () =>
      import('../features/admin-review/AdminReviewPage').then((m) => ({
        Component: m.AdminReviewPage,
      })),
  },
  {
    path: 'courses',
    title: 'Courses',
    roles: ['ADMIN', 'TEACHER', 'STUDENT'],
    lazy: () =>
      import('../features/courses/CourseListPage').then((m) => ({
        Component: m.CourseListPage,
      })),
  },
  {
    path: 'courses/:courseId/lessons/new',
    title: 'New lesson',
    roles: ['TEACHER'],
    lazy: () =>
      import('../features/lessons/LessonEditorPage').then((m) => ({
        Component: m.LessonEditorPage,
      })),
  },
  {
    path: 'courses/:courseId/progress',
    title: 'Class progress',
    roles: ['TEACHER', 'ADMIN'],
    lazy: () =>
      import('../features/progress/ClassProgressPage').then((m) => ({
        Component: m.ClassProgressPage,
      })),
  },
  {
    path: 'courses/:courseId',
    title: 'Course',
    roles: ['ADMIN', 'TEACHER', 'STUDENT'],
    lazy: () =>
      import('../features/courses/CourseDetailPage').then((m) => ({
        Component: m.CourseDetailPage,
      })),
  },
  {
    path: 'lessons/:lessonId/edit',
    title: 'Edit lesson',
    roles: ['TEACHER'],
    lazy: () =>
      import('../features/lessons/LessonEditorPage').then((m) => ({
        Component: m.LessonEditorPage,
      })),
  },
  {
    path: 'lessons/:lessonId',
    title: 'Lesson',
    roles: ROLES,
    lazy: () =>
      import('../features/lessons/LessonReaderPage').then((m) => ({
        Component: m.LessonReaderPage,
      })),
  },
  {
    path: 'questions/generate',
    title: 'Generate questions',
    roles: ['TEACHER'],
    lazy: () =>
      import('../features/question-generate/QuestionGeneratePage').then(
        (m) => ({ Component: m.QuestionGeneratePage }),
      ),
  },
  {
    path: 'questions',
    title: 'Question bank',
    roles: ['TEACHER', 'TUTOR'],
    lazy: () =>
      import('../features/questions/QuestionBankPage').then((m) => ({
        Component: m.QuestionBankPage,
      })),
  },
  {
    path: 'practice',
    title: 'Practice',
    roles: ['STUDENT'],
    lazy: () =>
      import('../features/practice/PracticeListPage').then((m) => ({
        Component: m.PracticeListPage,
      })),
  },
  {
    path: 'practice/:sessionId/results',
    title: 'Practice results',
    roles: ['STUDENT', 'TUTOR', 'TEACHER', 'PARENT'],
    lazy: () =>
      import('../features/practice/PracticeResultsPage').then((m) => ({
        Component: m.PracticeResultsPage,
      })),
  },
  {
    path: 'practice/:sessionId',
    title: 'Writing board',
    roles: ['STUDENT'],
    lazy: () =>
      import('../features/practice/WritingBoardPage').then((m) => ({
        Component: m.WritingBoardPage,
      })),
  },
  {
    path: 'progress',
    title: 'Progress',
    roles: ['STUDENT'],
    lazy: () =>
      import('../features/progress/ProgressPage').then((m) => ({
        Component: m.ProgressPage,
      })),
  },
  {
    path: 'students',
    title: 'Students',
    roles: ['TUTOR', 'PARENT'],
    lazy: () =>
      import('../features/students/StudentListPage').then((m) => ({
        Component: m.StudentListPage,
      })),
  },
  {
    path: 'students/:studentId',
    title: 'Student progress',
    roles: ['TUTOR', 'PARENT', 'TEACHER'],
    lazy: () =>
      import('../features/students/StudentPage').then((m) => ({
        Component: m.StudentPage,
      })),
  },
  {
    path: 'class-progress',
    title: 'Class progress',
    roles: ['TEACHER', 'ADMIN'],
    lazy: () =>
      import('../features/progress/ClassProgressPage').then((m) => ({
        Component: m.ClassProgressPage,
      })),
  },
  {
    path: 'chat/:conversationId?',
    title: 'Tutor chat',
    roles: ['STUDENT'],
    lazy: () =>
      import('../features/chat/ChatPage').then((m) => ({
        Component: m.ChatPage,
      })),
  },
  {
    path: 'notifications',
    title: 'Notifications',
    roles: ROLES,
    lazy: () =>
      import('../features/notifications/NotificationsPage').then((m) => ({
        Component: m.NotificationsPage,
      })),
  },
];

function toRoute({ path, title, roles, lazy }: PageRoute): RouteObject {
  const page: RouteObject = lazy
    ? { index: true, lazy }
    : { index: true, element: <PlannedPage /> };
  return {
    path,
    handle: { title },
    element: <RequireRole roles={roles} />,
    children: [page],
  };
}

export const routes: RouteObject[] = [
  {
    errorElement: <RouteError />,
    children: [
      { index: true, element: <HomeRedirect /> },
      {
        element: <AppShell />,
        children: [
          { errorElement: <RouteError />, children: pages.map(toRoute) },
        ],
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
];
