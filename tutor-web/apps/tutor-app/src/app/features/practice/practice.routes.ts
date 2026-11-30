import { Routes } from '@angular/router';
import { roleGuard } from '@tutor-web/auth';
import { canLeaveBoard, WritingBoardPage } from './writing-board-page';

export const practiceRoutes: Routes = [
  {
    path: '',
    title: 'Practice · AI Tutor',
    canActivate: [roleGuard('STUDENT')],
    loadComponent: () => import('./practice-list').then((m) => m.PracticeList),
  },
  {
    path: ':sessionId/results',
    title: 'Practice results · AI Tutor',
    canActivate: [roleGuard('STUDENT', 'TUTOR', 'TEACHER', 'PARENT')],
    loadComponent: () =>
      import('./practice-results').then((m) => m.PracticeResults),
  },
  {
    path: ':sessionId',
    title: 'Writing board · AI Tutor',
    canActivate: [roleGuard('STUDENT')],
    canDeactivate: [canLeaveBoard],
    component: WritingBoardPage,
  },
];
