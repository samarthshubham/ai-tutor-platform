import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type {
  Course,
  PracticeSession,
  Role,
  TopicMastery,
} from '../../api/models';
import { course, itemAt, pageOf, staffLesson } from '../../test/fixtures';
import { server } from '../../test/server';
import { demoUser, renderRoutes } from '../../test/session';
import { CourseListPage } from './CourseListPage';

function serveCourses(...responses: (Course[] | 'error')[]) {
  let call = 0;
  server.use(
    http.get('*/api/courses', ({ request }) => {
      const next = responses[Math.min(call, responses.length - 1)];
      call += 1;
      if (next === 'error' || next === undefined) {
        return HttpResponse.json(
          { code: 'X', message: 'Courses failed' },
          { status: 500 },
        );
      }
      const page = Number(new URL(request.url).searchParams.get('page'));
      return HttpResponse.json(
        pageOf(next, { page, totalPages: 2, totalElements: 21 }),
      );
    }),
  );
}

function renderList(role: Role = 'TEACHER', path = '/courses') {
  return renderRoutes(
    [
      { path: '/courses', element: <CourseListPage /> },
      { path: '/courses/:courseId', element: <h1>Course page</h1> },
    ],
    { user: demoUser(role), initialEntries: [path] },
  );
}

const field = (name: RegExp) => screen.getByRole('textbox', { name });

describe('CourseListPage for staff', () => {
  it('lists courses with details and pages through them', async () => {
    serveCourses([
      course(),
      course({
        id: 'c-2',
        title: 'Old course',
        status: 'ARCHIVED',
        description: null,
      }),
    ]);
    const { router } = renderList();

    expect(screen.getByRole('status')).toHaveTextContent('Loading courses…');
    expect(
      await screen.findByRole('link', { name: 'Plant Science' }),
    ).toHaveAttribute('href', '/courses/c-1');
    expect(
      screen.getAllByText('Science · Grade 8 · Tara Teacher'),
    ).toHaveLength(2);
    expect(screen.getByText('How plants grow.')).toBeInTheDocument();
    expect(screen.getByText('Archived')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(router.state.location.search).toBe('?page=1');
  });

  it('shows the staff empty state', async () => {
    serveCourses([]);
    renderList();

    expect(
      await screen.findByText('Create a course to add topics and lessons.'),
    ).toBeInTheDocument();
  });

  it('shows a loading error with a working retry', async () => {
    serveCourses('error', [course()]);
    renderList();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Courses failed',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(
      await screen.findByRole('link', { name: 'Plant Science' }),
    ).toBeInTheDocument();
  });

  it('creates a course as a teacher and opens it', async () => {
    serveCourses([]);
    let body: unknown;
    server.use(
      http.post('*/api/courses', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(course({ id: 'c-9' }));
      }),
    );
    const { router } = renderList();

    await userEvent.click(
      await screen.findByRole('button', { name: 'New course' }),
    );
    const create = screen.getByRole('button', { name: 'Create course' });
    expect(create).toBeDisabled();
    await userEvent.type(field(/Course title/), 'Plant Science');
    await userEvent.type(field(/Subject/), 'Science');
    const grade = screen.getByRole('spinbutton', { name: /Grade level/ });
    await userEvent.clear(grade);
    await userEvent.type(grade, '8');
    await userEvent.click(create);

    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/courses/c-9'),
    );
    expect(body).toEqual({
      title: 'Plant Science',
      subject: 'Science',
      gradeLevel: 8,
      description: null,
      teacherId: null,
    });
  });

  it('keeps the form open with the error when creating fails, and cancels', async () => {
    serveCourses([]);
    server.use(
      http.post('*/api/courses', () =>
        HttpResponse.json(
          { code: 'X', message: 'Create failed' },
          { status: 400 },
        ),
      ),
    );
    renderList();

    await userEvent.click(
      await screen.findByRole('button', { name: 'New course' }),
    );
    await userEvent.type(field(/Course title/), 'T');
    await userEvent.type(field(/Subject/), 'S');
    await userEvent.type(field(/Description/), 'About');
    await userEvent.click(
      screen.getByRole('button', { name: 'Create course' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Create failed');

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('form', { name: 'New course' })).toBeNull();
    expect(
      screen.getByRole('button', { name: 'New course' }),
    ).toBeInTheDocument();
  });

  it('makes an admin choose a teacher', async () => {
    serveCourses([]);
    let teacherCalls = 0;
    server.use(
      http.get('*/api/users', ({ request }) => {
        teacherCalls += 1;
        const q = new URL(request.url).searchParams.get('q');
        if (q === 'nobody') {
          return HttpResponse.json(pageOf([]));
        }
        if (q === 'broken') {
          return HttpResponse.json(
            { code: 'X', message: 'Search failed' },
            { status: 500 },
          );
        }
        return HttpResponse.json(
          pageOf([
            {
              ...demoUser('TEACHER'),
              id: 't-2',
              displayName: 'Theo Teacher',
              username: 'teacher2',
            },
          ]),
        );
      }),
    );
    let body: unknown;
    server.use(
      http.post('*/api/courses', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(course({ id: 'c-9' }));
      }),
    );
    renderList('ADMIN');

    await userEvent.click(
      await screen.findByRole('button', { name: 'New course' }),
    );
    await userEvent.type(field(/Course title/), 'Plant Science');
    await userEvent.type(field(/Subject/), 'Science');
    expect(
      screen.getByRole('button', { name: 'Create course' }),
    ).toBeDisabled();

    const teacherQuery = field(/Teacher name or username/);
    await userEvent.type(teacherQuery, 'nobody');
    await userEvent.click(
      screen.getByRole('button', { name: 'Find teachers' }),
    );
    expect(await screen.findByText('No matching teachers')).toBeInTheDocument();

    await userEvent.clear(teacherQuery);
    await userEvent.type(teacherQuery, 'broken');
    await userEvent.click(
      screen.getByRole('button', { name: 'Find teachers' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Search failed');

    await userEvent.clear(teacherQuery);
    await userEvent.type(teacherQuery, 'theo');
    await userEvent.click(
      screen.getByRole('button', { name: 'Find teachers' }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Find teachers' }),
    );
    await userEvent.selectOptions(
      await screen.findByRole('combobox', { name: /Teacher/ }),
      'Theo Teacher (teacher2)',
    );
    expect(teacherCalls).toBe(4);
    await userEvent.click(
      screen.getByRole('button', { name: 'Create course' }),
    );

    await waitFor(() => expect(body).toMatchObject({ teacherId: 't-2' }));
  });
});

describe('CourseListPage for students', () => {
  const session = {
    id: 'p-1',
    courseId: 'c-1',
    title: 'Light practice',
    status: 'IN_PROGRESS',
    createdAt: '2026-12-24T10:00:00Z',
    items: [
      { attempt: { status: 'GRADED' } },
      { attempt: { status: 'DRAFT' } },
    ],
  } as unknown as PracticeSession;
  const older = {
    ...session,
    id: 'p-0',
    title: 'Older',
    createdAt: '2026-12-01T10:00:00Z',
  };
  const mastery: TopicMastery[] = [
    {
      topicId: 'tp-1',
      topicName: 'Light',
      mastery: 0.9,
      band: 'SECURE',
      attempts: 3,
      updatedAt: '',
    },
    {
      topicId: 'tp-2',
      topicName: 'Roots',
      mastery: 0.3,
      band: 'BEGINNING',
      attempts: 2,
      updatedAt: '',
    },
  ];

  function serveStudent({
    sessions = [session, older],
  }: { sessions?: PracticeSession[] } = {}) {
    serveCourses([course(), course({ id: 'c-2', title: 'Maths' })]);
    server.use(
      http.get('*/api/practice-sessions', () =>
        HttpResponse.json(pageOf(sessions)),
      ),
      http.get('*/api/students/u-1/mastery', ({ request }) =>
        new URL(request.url).searchParams.get('courseId') === 'c-1'
          ? HttpResponse.json(mastery)
          : HttpResponse.json(
              { code: 'X', message: 'No mastery' },
              { status: 500 },
            ),
      ),
      http.get('*/api/courses/c-1/lessons', () =>
        HttpResponse.json(
          pageOf([
            staffLesson(),
            staffLesson({ id: 'l-2', topicId: 'tp-2', title: 'Root hairs' }),
          ]),
        ),
      ),
      http.get('*/api/courses/c-2/lessons', () =>
        HttpResponse.json(pageOf([])),
      ),
    );
  }

  it('shows the continue card, the course count and course cards', async () => {
    serveStudent();
    renderList('STUDENT');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'My courses' }),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Start practice' }),
    );
    expect(
      await screen.findByRole('dialog', { name: 'Start practice' }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(
      await screen.findByRole('heading', { name: /Your courses/ }),
    ).toHaveTextContent('21');

    const resume = await screen.findByRole('region', {
      name: 'Continue practice',
    });
    expect(resume).toHaveTextContent('Light practice');
    expect(resume).toHaveTextContent('Plant Science · 1 of 2 answered');
    expect(
      within(resume).getByRole('link', { name: 'Resume' }),
    ).toHaveAttribute('href', '/practice/p-1');

    const cards = screen.getAllByRole('article');
    const science = itemAt(cards, 0);
    const maths = itemAt(cards, 1);
    expect(
      await within(science).findByRole('meter', { name: 'Course mastery' }),
    ).toHaveAttribute('aria-valuenow', '60');
    expect(within(science).getByText('60%')).toBeInTheDocument();
    expect(
      within(science).getByText('Tara Teacher · 2 lessons · 2 topics'),
    ).toBeInTheDocument();
    expect(within(science).getByText('Next: Root hairs')).toBeInTheDocument();
    expect(
      within(science).getByRole('link', { name: 'Open Root hairs' }),
    ).toHaveAttribute('href', '/lessons/l-2');
    expect(
      await within(maths).findByText('Science · Grade 8'),
    ).toBeInTheDocument();
    expect(
      within(maths).getByRole('link', { name: 'Open Maths' }),
    ).toHaveAttribute('href', '/courses/c-2');
    expect(within(maths).queryByRole('meter')).toBeNull();
  });

  it('hides the continue card without a session in progress', async () => {
    serveStudent({ sessions: [] });
    renderList('STUDENT');

    expect(await screen.findAllByRole('article')).toHaveLength(2);
    expect(
      screen.queryByRole('region', { name: 'Continue practice' }),
    ).toBeNull();
  });

  it('shows the student empty state', async () => {
    serveCourses([]);
    renderList('STUDENT');

    expect(
      await screen.findByText('Your enrolled courses will appear here.'),
    ).toBeInTheDocument();
  });
});
