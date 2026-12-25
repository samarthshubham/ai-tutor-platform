import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { Course, PracticeSession } from '../../api/models';
import {
  choiceItem,
  course,
  grade,
  pageOf,
  practiceSession,
  writtenItem,
} from '../../test/fixtures';
import { server } from '../../test/server';
import { demoUser, renderRoutes } from '../../test/session';
import { PracticeListPage } from './PracticeListPage';

function serve({
  sessions = [] as PracticeSession[],
  courses = [course()] as Course[],
} = {}) {
  const started: unknown[] = [];
  server.use(
    http.get('*/api/practice-sessions', () =>
      HttpResponse.json(pageOf(sessions)),
    ),
    http.get('*/api/courses', () => HttpResponse.json(pageOf(courses))),
    http.post('*/api/practice-sessions', async ({ request }) => {
      started.push(await request.json());
      return HttpResponse.json(practiceSession({ id: 's-9' }), { status: 201 });
    }),
  );
  return { started };
}

function renderList() {
  return renderRoutes(
    [
      { path: '/practice', element: <PracticeListPage /> },
      { path: '/practice/:sessionId', element: <h1>Board</h1> },
    ],
    { user: demoUser('STUDENT'), initialEntries: ['/practice'] },
  );
}

async function chooseOption(label: RegExp, option: string) {
  await userEvent.click(screen.getByRole('combobox', { name: label }));
  await userEvent.click(await screen.findByRole('option', { name: option }));
}

describe('PracticeListPage', () => {
  it('groups sessions by status with progress and the right action', async () => {
    serve({
      sessions: [
        practiceSession({
          items: [writtenItem({ status: 'GRADING' }), choiceItem()],
        }),
        practiceSession({
          id: 's-2',
          title: 'Assigned set',
          mode: 'ASSIGNED',
          status: 'SUBMITTED',
          dueAt: '2026-12-28T10:00:00Z',
        }),
        practiceSession({
          id: 's-3',
          title: 'Adaptive set',
          mode: 'ADAPTIVE',
          status: 'GRADED',
          averageScore: 90,
          items: [writtenItem({ status: 'GRADED', grade: grade() })],
        }),
      ],
    });
    renderList();

    const progress = await screen.findByRole('region', { name: 'In progress' });
    expect(within(progress).getByText('1 of 2')).toBeInTheDocument();
    expect(
      within(progress).getByText('Topic practice · Dec 20, 2026'),
    ).toBeInTheDocument();
    expect(
      within(progress).getByRole('link', {
        name: 'Resume Photosynthesis practice',
      }),
    ).toHaveAttribute('href', '/practice/s-1');
    const waiting = screen.getByRole('region', { name: 'Waiting for grades' });
    expect(
      within(waiting).getByText('Assigned · Due Dec 28, 2026'),
    ).toBeInTheDocument();
    expect(within(waiting).getByText('Grading')).toBeInTheDocument();
    const done = screen.getByRole('region', { name: 'Done' });
    expect(
      within(done).getByText('Adaptive · Dec 20, 2026 · 90%'),
    ).toBeInTheDocument();
    expect(
      within(done).getByRole('link', { name: 'Results Adaptive set' }),
    ).toHaveAttribute('href', '/practice/s-3/results');
  });

  it('starts topic practice from the empty state', async () => {
    const api = serve();
    const { router } = renderList();

    const empty = await screen.findByRole('region', {
      name: 'No practice sessions yet',
    });
    await userEvent.click(
      within(empty).getByRole('button', { name: 'Start practice' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Start practice',
    });
    const start = within(dialog).getByRole('button', { name: 'Start' });
    expect(start).toBeDisabled();
    await chooseOption(/Course/, 'Plant Science');
    await chooseOption(/Topic/, 'Light');
    const count = within(dialog).getByRole('spinbutton', {
      name: 'Number of questions',
    });
    await userEvent.clear(count);
    await userEvent.type(count, '4');
    await waitFor(() => expect(start).toBeEnabled());
    await userEvent.click(start);

    expect(
      await screen.findByRole('heading', { name: 'Board' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/practice/s-9');
    expect(api.started).toEqual([
      { courseId: 'c-1', mode: 'SELF', topicId: 'tp-1', questionCount: 4 },
    ]);
  });

  it('starts adaptive practice without a topic and rejects a count above ten', async () => {
    const api = serve({ sessions: [practiceSession()] });
    renderList();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Start practice' }),
    );
    const dialog = await screen.findByRole('dialog');
    await chooseOption(/Course/, 'Plant Science');
    await userEvent.click(
      within(dialog).getByRole('radio', { name: /Adaptive/ }),
    );
    expect(
      within(dialog).queryByRole('combobox', { name: /Topic/ }),
    ).toBeNull();
    const count = within(dialog).getByRole('spinbutton', {
      name: 'Number of questions',
    });
    await userEvent.clear(count);
    await userEvent.type(count, '11');
    const start = within(dialog).getByRole('button', { name: 'Start' });
    await waitFor(() => expect(start).toBeDisabled());
    await userEvent.clear(count);
    await userEvent.type(count, '3');
    await waitFor(() => expect(start).toBeEnabled());
    await userEvent.click(start);

    await screen.findByRole('heading', { name: 'Board' });
    expect(api.started).toEqual([
      { courseId: 'c-1', mode: 'ADAPTIVE', questionCount: 3 },
    ]);
  });

  it('explains when no course is available and closes on cancel', async () => {
    serve({ sessions: [practiceSession()], courses: [] });
    renderList();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Start practice' }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByText('No courses available'),
    ).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Cancel' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('shows the start error and the list error with retry', async () => {
    serve();
    server.use(
      http.post('*/api/practice-sessions', () =>
        HttpResponse.json(
          {
            code: 'NO_QUESTIONS',
            message: 'No approved questions for this topic.',
          },
          { status: 422 },
        ),
      ),
    );
    const { unmount } = renderList();
    await screen.findByText('No practice sessions yet');
    await userEvent.click(
      screen.getByRole('button', { name: 'Start practice' }),
    );
    await chooseOption(/Course/, 'Plant Science');
    await chooseOption(/Topic/, 'Light');
    const start = screen.getByRole('button', { name: 'Start' });
    await waitFor(() => expect(start).toBeEnabled());
    await userEvent.click(start);
    expect(
      await screen.findByText('No approved questions for this topic.'),
    ).toBeInTheDocument();
    unmount();

    server.use(
      http.get('*/api/practice-sessions', () =>
        HttpResponse.json({ code: 'ERROR', message: 'Down.' }, { status: 500 }),
      ),
    );
    renderList();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
