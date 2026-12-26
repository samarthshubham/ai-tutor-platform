import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { PracticeSession, Role } from '../../api/models';
import {
  course,
  grade,
  pageOf,
  practiceSession,
  question,
  studentProgress,
  topicMastery,
  writtenItem,
} from '../../test/fixtures';
import { server } from '../../test/server';
import { demoUser, renderRoutes } from '../../test/session';
import { StudentPage } from './StudentPage';

const sam = { id: 'st-1', displayName: 'Sam Student', role: 'STUDENT' };
const earth = course({
  id: 'c-2',
  title: 'Earth Science',
  topics: [{ id: 'tp-9', name: 'Rocks', position: 1 }],
});

function serve({
  sessions = [
    practiceSession({
      studentId: 'st-1',
      status: 'GRADED',
      averageScore: 82.5,
      items: [
        writtenItem({
          status: 'GRADED',
          grade: grade(),
          submittedAt: '2026-12-22T09:00:00Z',
        }),
      ],
    }),
    practiceSession({
      id: 's-2',
      title: 'Review energy transfer',
      studentId: 'st-1',
      mode: 'ASSIGNED',
      dueAt: '2026-12-30T09:00:00Z',
      items: [writtenItem()],
    }),
    practiceSession({
      id: 's-3',
      title: 'Waiting set',
      status: 'SUBMITTED',
      studentId: 'st-1',
    }),
    practiceSession({
      id: 's-4',
      title: 'Rocks set',
      courseId: 'c-2',
      studentId: 'st-1',
      mode: 'ADAPTIVE',
    }),
  ] as PracticeSession[],
} = {}) {
  const assigned: unknown[] = [];
  server.use(
    http.get('*/api/courses', () =>
      HttpResponse.json(
        pageOf([course(), earth, course({ id: 'c-3', title: 'Other' })]),
      ),
    ),
    http.get('*/api/students/st-1/mastery', ({ request }) => {
      const courseId = new URL(request.url).searchParams.get('courseId');
      if (courseId === 'c-3') {
        return HttpResponse.json(
          { code: 'NOT_FOUND', message: 'Not enrolled.' },
          { status: 404 },
        );
      }
      return HttpResponse.json(courseId === 'c-1' ? [topicMastery()] : []);
    }),
    http.get('*/api/students/st-1/progress', ({ request }) =>
      HttpResponse.json(
        new URL(request.url).searchParams.get('courseId') === 'c-1'
          ? studentProgress()
          : studentProgress({ attemptsGraded: 0 }),
      ),
    ),
    http.get('*/api/me/students', () => HttpResponse.json([sam])),
    http.get('*/api/courses/:id/students', () => HttpResponse.json([sam])),
    http.get('*/api/practice-sessions', () =>
      HttpResponse.json(pageOf(sessions)),
    ),
    http.get('*/api/questions', ({ request }) => {
      const topicId = new URL(request.url).searchParams.get('topicId');
      return HttpResponse.json(
        pageOf(
          topicId === 'tp-2'
            ? []
            : [
                question({ status: 'APPROVED' }),
                question({
                  id: 'q-3',
                  status: 'APPROVED',
                  stem: 'Name a gas.',
                }),
              ],
        ),
      );
    }),
    http.post('*/api/practice-assignments', async ({ request }) => {
      assigned.push(await request.json());
      return HttpResponse.json(
        practiceSession({ id: 's-9', courseId: 'c-1' }),
        { status: 201 },
      );
    }),
  );
  return { assigned };
}

function renderPage(role: Role, path = '/students/st-1') {
  return renderRoutes(
    [{ path: '/students/:studentId', element: <StudentPage /> }],
    {
      user: demoUser(role),
      initialEntries: [path],
    },
  );
}

describe('StudentPage', () => {
  it('shows a tutor the enrolled courses, mastery, sessions and progress', async () => {
    serve();
    renderPage('TUTOR');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Sam Student' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText(
        'Plant Science · Earth Science · Last practice Dec 22, 2026',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My students' })).toHaveAttribute(
      'href',
      '/students',
    );
    expect(screen.getByRole('tab', { name: 'Plant Science' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.queryByRole('tab', { name: 'Other' })).toBeNull();
    expect(screen.getByText('Developing · 45%')).toBeInTheDocument();

    const table = screen.getByRole('table', { name: 'Practice sessions' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('Self practice · Dec 20, 2026Graded');
    expect(rows[0]).toHaveTextContent('82.5%');
    expect(
      within(rows[0] as HTMLElement).getByRole('link', {
        name: 'Results for Photosynthesis practice',
      }),
    ).toBeInTheDocument();
    expect(rows[1]).toHaveTextContent('Due Dec 30, 2026');
    expect(rows[1]).toHaveTextContent('Assigned');
    expect(
      within(rows[1] as HTMLElement).getByRole('link', {
        name: 'View Review energy transfer',
      }),
    ).toBeInTheDocument();
    expect(rows[2]).toHaveTextContent('Waiting for grades');
    expect(screen.getByText('Score trend')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('tab', { name: 'Earth Science' }));
    expect(await screen.findByText('Rocks set')).toBeInTheDocument();
    expect(screen.getByText('In progress')).toBeInTheDocument();
    expect(screen.getByText('No graded practice yet')).toBeInTheDocument();
    expect(screen.queryByText('Score trend')).toBeNull();
  });

  it('opens the course from the link and lets a teacher go back to class progress', async () => {
    serve();
    renderPage('TEACHER', '/students/st-1?courseId=c-2');

    expect(
      await screen.findByRole('tab', { name: 'Earth Science' }),
    ).toHaveAttribute('aria-selected', 'true');
    expect(
      screen.getByRole('link', { name: 'Back to class progress' }),
    ).toHaveAttribute('href', '/courses/c-2/progress');
    expect(screen.queryByRole('link', { name: 'My students' })).toBeNull();
  });

  it('assigns approved practice and shows it in the sessions table', async () => {
    const api = serve();
    renderPage('TUTOR');

    await userEvent.click(
      await screen.findByRole('button', { name: 'Assign practice' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Assign practice to Sam Student',
    });
    const assign = within(dialog).getByRole('button', {
      name: 'Assign practice',
    });
    expect(assign).toBeDisabled();
    await userEvent.type(
      within(dialog).getByRole('textbox', { name: 'Title' }),
      '  Review light  ',
    );
    await userEvent.click(
      await within(dialog).findByRole('checkbox', {
        name: /What do plants need/,
      }),
    );
    expect(within(dialog).getByText('1 selected')).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole('checkbox', { name: /Name a gas/ }),
    );
    await userEvent.click(
      within(dialog).getByRole('checkbox', { name: /Name a gas/ }),
    );
    await waitFor(() => expect(assign).toBeEnabled());
    await userEvent.click(assign);

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.assigned).toEqual([
      {
        studentId: 'st-1',
        courseId: 'c-1',
        title: 'Review light',
        questionIds: ['q-1'],
        dueAt: null,
      },
    ]);
  });

  it('filters questions by topic, sends a due date and clears the choice when the course changes', async () => {
    const api = serve();
    renderPage('TUTOR');

    await userEvent.click(
      await screen.findByRole('button', { name: 'Assign practice' }),
    );
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(
      await within(dialog).findByRole('checkbox', {
        name: /What do plants need/,
      }),
    );
    await userEvent.click(
      within(dialog).getByRole('combobox', { name: 'Course' }),
    );
    await userEvent.click(
      await screen.findByRole('option', { name: 'Earth Science' }),
    );
    expect(within(dialog).getByText('0 selected')).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole('combobox', { name: 'Course' }),
    );
    await userEvent.click(
      await screen.findByRole('option', { name: 'Plant Science' }),
    );
    await userEvent.click(
      within(dialog).getByRole('combobox', { name: 'Filter by topic' }),
    );
    await userEvent.click(await screen.findByRole('option', { name: 'Roots' }));
    expect(
      await within(dialog).findByText('No approved questions'),
    ).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole('combobox', { name: 'Filter by topic' }),
    );
    await userEvent.click(
      await screen.findByRole('option', { name: 'All topics' }),
    );
    await userEvent.click(
      await within(dialog).findByRole('checkbox', { name: /Name a gas/ }),
    );
    await userEvent.type(
      within(dialog).getByRole('textbox', { name: 'Title' }),
      'Gases',
    );
    await userEvent.type(
      within(dialog).getByLabelText('Due date and time (optional)'),
      '2026-12-30T09:00',
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Assign practice' }),
    );

    await waitFor(() => expect(api.assigned).toHaveLength(1));
    expect(api.assigned[0]).toMatchObject({
      courseId: 'c-1',
      questionIds: ['q-3'],
      dueAt: new Date('2026-12-30T09:00').toISOString(),
    });
  });

  it('shows assign errors and closes on cancel', async () => {
    serve();
    server.use(
      http.post('*/api/practice-assignments', () =>
        HttpResponse.json(
          { code: 'CONFLICT', message: 'Question is retired.' },
          { status: 409 },
        ),
      ),
    );
    renderPage('TEACHER');

    await userEvent.click(
      await screen.findByRole('button', { name: 'Assign practice' }),
    );
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(
      within(dialog).getByRole('textbox', { name: 'Title' }),
      'Review',
    );
    await userEvent.click(
      await within(dialog).findByRole('checkbox', {
        name: /What do plants need/,
      }),
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Assign practice' }),
    );
    expect(
      await within(dialog).findByText('Question is retired.'),
    ).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Cancel' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('hides assigning from parents and shows empty sessions', async () => {
    serve({ sessions: [] });
    renderPage('PARENT');

    expect(await screen.findByText('No practice sessions')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Assign practice' }),
    ).toBeNull();
    expect(
      screen.getByRole('link', { name: 'My children' }),
    ).toBeInTheDocument();
  });

  it('returns not found for a student outside the list and errors with retry', async () => {
    serve();
    server.use(http.get('*/api/me/students', () => HttpResponse.json([])));
    const { unmount } = renderPage('TUTOR');
    expect(await screen.findByText('Student not found.')).toBeInTheDocument();
    unmount();

    serve();
    server.use(
      http.get('*/api/students/st-1/progress', () =>
        HttpResponse.json({ code: 'ERROR', message: 'Down.' }, { status: 500 }),
      ),
    );
    const second = renderPage('TUTOR');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    second.unmount();

    serve();
    server.use(
      http.get('*/api/practice-sessions', () =>
        HttpResponse.json({ code: 'ERROR', message: 'Down.' }, { status: 500 }),
      ),
    );
    renderPage('TUTOR');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('shows the empty state for a student without courses', async () => {
    serve();
    server.use(http.get('*/api/courses', () => HttpResponse.json(pageOf([]))));
    renderPage('TUTOR');
    expect(
      await screen.findByText(
        'Course progress appears after this student enrolls.',
      ),
    ).toBeInTheDocument();
  });
});
