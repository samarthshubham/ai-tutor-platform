import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { Course, StudentProgress } from '../../api/models';
import {
  course,
  grade,
  pageOf,
  practiceSession,
  studentProgress,
  topicMastery,
  writtenItem,
} from '../../test/fixtures';
import { server } from '../../test/server';
import { demoUser, renderRoutes } from '../../test/session';
import { ProgressPage } from './ProgressPage';

function serve({
  courses = [
    course(),
    course({ id: 'c-2', title: 'Earth Science' }),
  ] as Course[],
  progress = studentProgress() as StudentProgress,
} = {}) {
  const started: unknown[] = [];
  server.use(
    http.get('*/api/courses', () => HttpResponse.json(pageOf(courses))),
    http.get('*/api/students/u-1/progress', ({ request }) =>
      new URL(request.url).searchParams.get('courseId') === 'c-2'
        ? HttpResponse.json(studentProgress({ attemptsGraded: 0 }))
        : HttpResponse.json(progress),
    ),
    http.get('*/api/students/u-1/mastery', () =>
      HttpResponse.json([
        topicMastery(),
        topicMastery({
          topicId: 'tp-2',
          topicName: 'Roots',
          mastery: 0.2,
          band: 'BEGINNING',
        }),
        topicMastery({
          topicId: 'tp-3',
          topicName: 'Water',
          mastery: 0.8,
          band: 'SECURE',
        }),
      ]),
    ),
    http.get('*/api/practice-sessions', () =>
      HttpResponse.json(
        pageOf([
          practiceSession({
            items: [writtenItem({ status: 'GRADED', grade: grade() })],
          }),
        ]),
      ),
    ),
    http.post('*/api/practice-sessions', async ({ request }) => {
      started.push(await request.json());
      return HttpResponse.json(practiceSession({ id: 's-9' }), { status: 201 });
    }),
  );
  return { started };
}

function renderPage() {
  return renderRoutes(
    [
      { path: '/progress', element: <ProgressPage /> },
      { path: '/practice/:sessionId', element: <h1>Board</h1> },
      { path: '/practice', element: <h1>Practice list</h1> },
    ],
    { user: demoUser('STUDENT'), initialEntries: ['/progress'] },
  );
}

describe('ProgressPage', () => {
  it('shows totals, mastery bands, the score trend with its table and recent attempts', async () => {
    serve();
    renderPage();

    expect(await screen.findByText('72.5%')).toBeInTheDocument();
    expect(screen.getByText('Completed sessions')).toBeInTheDocument();
    const mastery = screen.getByRole('list', { name: 'Mastery by topic' });
    expect(within(mastery).getByText('Developing · 45%')).toBeInTheDocument();
    expect(within(mastery).getByText('Beginning · 20%')).toBeInTheDocument();
    expect(within(mastery).getByText('Secure · 80%')).toBeInTheDocument();
    expect(
      screen.getByRole('meter', { name: 'Light mastery' }),
    ).toHaveAttribute('aria-valuenow', '0.45');

    expect(
      screen.getByRole('img', { name: /Average score by UTC date/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('Dec 18')).toBeInTheDocument();
    expect(screen.getByText('Dec 20')).toBeInTheDocument();
    await userEvent.click(screen.getByText('Show score trend data'));
    const table = screen.getByRole('table', {
      name: 'Average score by UTC date',
    });
    const rows = within(table).getAllByRole('row');
    expect(rows[1]).toHaveTextContent('Dec 18, 202660%3');
    expect(
      screen.getByRole('link', { name: 'View Light result' }),
    ).toHaveAttribute('href', '/practice/s-1/results');
  });

  it('starts practice on a weak topic', async () => {
    const api = serve();
    const { router } = renderPage();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Practise this: Roots' }),
    );

    expect(
      await screen.findByRole('heading', { name: 'Board' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/practice/s-9');
    expect(api.started).toEqual([
      { courseId: 'c-1', topicId: 'tp-2', mode: 'SELF', questionCount: 5 },
    ]);
  });

  it('switches course and shows the empty state without graded practice', async () => {
    serve();
    const { router } = renderPage();

    await screen.findByText('72.5%');
    await userEvent.click(screen.getByRole('combobox', { name: 'Course' }));
    await userEvent.click(
      await screen.findByRole('option', { name: 'Earth Science' }),
    );

    expect(
      await screen.findByText('No graded practice yet'),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Go to practice' }),
    );
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/practice'),
    );
  });

  it('shows a single-day trend, no weak topics and no recent attempts', async () => {
    serve({
      progress: studentProgress({
        scoreByDay: [{ date: '2026-12-20', averageScore: 50, attempts: 1 }],
        weakTopics: [],
        recentAttempts: [],
      }),
    });
    renderPage();

    expect(
      await screen.findByText('No weak topics among graded attempts.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('No recent results available.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Dec 20')).toBeInTheDocument();
  });

  it('explains an empty trend and the missing enrolment', async () => {
    serve({ progress: studentProgress({ scoreByDay: [] }) });
    const { unmount } = renderPage();
    expect(
      await screen.findByText('No graded attempts in the last 14 days.'),
    ).toBeInTheDocument();
    unmount();

    serve({ courses: [] });
    renderPage();
    expect(await screen.findByText('No enrolled courses')).toBeInTheDocument();
  });

  it('shows errors with retry', async () => {
    serve();
    server.use(
      http.get('*/api/students/u-1/progress', () =>
        HttpResponse.json({ code: 'ERROR', message: 'Down.' }, { status: 500 }),
      ),
    );
    const { unmount } = renderPage();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    unmount();

    server.use(
      http.get('*/api/courses', () =>
        HttpResponse.json({ code: 'ERROR', message: 'Down.' }, { status: 500 }),
      ),
    );
    renderPage();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
