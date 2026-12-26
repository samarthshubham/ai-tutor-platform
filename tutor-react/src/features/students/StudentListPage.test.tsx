import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import type { Role } from '../../api/models';
import {
  attempt,
  course,
  pageOf,
  practiceSession,
  topicMastery,
  writtenItem,
} from '../../test/fixtures';
import { server } from '../../test/server';
import { demoUser, renderRoutes } from '../../test/session';
import { StudentListPage } from './StudentListPage';

function serve(
  students = [
    { id: 'st-1', displayName: 'Sam Student', role: 'STUDENT' },
    { id: 'st-2', displayName: 'Sara Student', role: 'STUDENT' },
  ],
) {
  server.use(
    http.get('*/api/me/students', () => HttpResponse.json(students)),
    http.get('*/api/courses', () =>
      HttpResponse.json(
        pageOf([course(), course({ id: 'c-2', title: 'Earth Science' })]),
      ),
    ),
    http.get('*/api/practice-sessions', () =>
      HttpResponse.json(
        pageOf([
          practiceSession({
            studentId: 'st-1',
            items: [writtenItem({ submittedAt: '2026-12-22T09:00:00Z' })],
          }),
          practiceSession({
            id: 's-2',
            studentId: 'st-1',
            mode: 'ASSIGNED',
            createdAt: '2026-12-25T09:00:00Z',
            items: [{ ...writtenItem(), attempt: attempt({ id: 'a-9' }) }],
          }),
        ]),
      ),
    ),
    http.get('*/api/students/st-1/mastery', ({ request }) =>
      new URL(request.url).searchParams.get('courseId') === 'c-1'
        ? HttpResponse.json([
            topicMastery({ mastery: 0.3 }),
            topicMastery({ topicId: 'tp-2', topicName: 'Roots', mastery: 0.1 }),
          ])
        : HttpResponse.json(
            { code: 'NOT_FOUND', message: 'Not enrolled.' },
            { status: 404 },
          ),
    ),
    http.get('*/api/students/st-2/mastery', () =>
      HttpResponse.json(
        { code: 'NOT_FOUND', message: 'Not enrolled.' },
        { status: 404 },
      ),
    ),
  );
}

function renderList(role: Role) {
  return renderRoutes([{ path: '/students', element: <StudentListPage /> }], {
    user: demoUser(role),
    initialEntries: ['/students'],
  });
}

describe('StudentListPage', () => {
  it('shows a card per student with mastery, last practice and weakest topic', async () => {
    serve();
    renderList('TUTOR');

    expect(
      screen.getByRole('heading', { name: 'My students' }),
    ).toBeInTheDocument();
    const cards = await screen.findAllByTestId('student-card');
    expect(cards).toHaveLength(2);
    const sam = within(cards[0] as HTMLElement);
    expect(sam.getByRole('link', { name: 'Sam Student' })).toHaveAttribute(
      'href',
      '/students/st-1',
    );
    expect(sam.getByText('Plant Science')).toBeInTheDocument();
    expect(sam.getByText('20%')).toBeInTheDocument();
    expect(sam.getByText('Needs help')).toBeInTheDocument();
    expect(sam.getByText('Dec 22, 2026')).toBeInTheDocument();
    expect(sam.getByText('Roots')).toBeInTheDocument();
    const sara = within(cards[1] as HTMLElement);
    expect(sara.getByText('No enrolled courses')).toBeInTheDocument();
    expect(sara.getByText('No grades yet')).toBeInTheDocument();
    expect(sara.getByText('No practice activity yet')).toBeInTheDocument();
    expect(sara.getByText('No graded topics yet')).toBeInTheDocument();
    expect(sara.queryByRole('meter')).toBeNull();
  });

  it('names children for parents and shows the empty state', async () => {
    serve([]);
    renderList('PARENT');

    expect(
      screen.getByRole('heading', { name: 'My children' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('No students yet')).toBeInTheDocument();
  });

  it('shows an error with retry', async () => {
    serve();
    server.use(
      http.get('*/api/students/st-1/mastery', () =>
        HttpResponse.json({ code: 'ERROR', message: 'Down.' }, { status: 500 }),
      ),
    );
    renderList('TUTOR');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
