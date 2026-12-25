import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { Course, Lesson, Role, UserSummary } from '../../api/models';
import {
  courseProgress,
  course,
  indexStatus,
  pageOf,
  publishedLesson,
  staffLesson,
} from '../../test/fixtures';
import { server } from '../../test/server';
import { demoUser, renderRoutes } from '../../test/session';
import { CourseDetailPage } from './CourseDetailPage';

const sam: UserSummary = {
  id: 's-1',
  displayName: 'Sam Student',
  role: 'STUDENT',
};
const ria: UserSummary = {
  id: 's-2',
  displayName: 'Ria Student',
  role: 'STUDENT',
};

function serve({
  courses = [course()],
  lessons = [
    staffLesson({
      id: 'l-2',
      topicId: 'tp-2',
      title: 'Root hairs',
      status: 'PUBLISHED',
      publishedVersion: 1,
    }),
    staffLesson({ reviewComment: 'Add an example.' }),
    staffLesson({
      id: 'l-3',
      topicId: 'gone',
      title: 'Loose lesson',
      status: 'ARCHIVED',
      publishedVersion: 2,
    }),
  ],
  students = [[sam]],
}: {
  courses?: Course[];
  lessons?: Lesson[];
  students?: UserSummary[][];
} = {}) {
  let courseCall = 0;
  let studentCall = 0;
  server.use(
    http.get('*/api/courses/c-1', () => {
      const next = courses[Math.min(courseCall, courses.length - 1)];
      courseCall += 1;
      return HttpResponse.json(next);
    }),
    http.get('*/api/courses/c-1/lessons', () =>
      HttpResponse.json(pageOf(lessons)),
    ),
    http.get('*/api/courses/c-1/students', () => {
      const next = students[Math.min(studentCall, students.length - 1)];
      studentCall += 1;
      return HttpResponse.json(next);
    }),
    http.get('*/api/lessons/:id/index-status', ({ params }) =>
      HttpResponse.json(indexStatus({ lessonId: String(params['id']) })),
    ),
  );
}

function renderDetail(role: Role = 'TEACHER', path = '/courses/c-1') {
  return renderRoutes(
    [
      { path: '/courses/:courseId', element: <CourseDetailPage /> },
      {
        path: '/courses/:courseId/lessons/new',
        element: <h1>New lesson page</h1>,
      },
    ],
    { user: demoUser(role), initialEntries: [path] },
  );
}

async function openTab(name: string) {
  await userEvent.click(await screen.findByRole('tab', { name }));
}

describe('CourseDetailPage', () => {
  it('groups lessons by topic with status and index chips', async () => {
    serve();
    renderDetail();

    expect(screen.getByRole('status')).toHaveTextContent('Loading course…');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Plant Science' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText('3 lessons · 2 topics · 1 student'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Science · Grade 8 · Tara Teacher'),
    ).toBeInTheDocument();
    expect(screen.getByText('How plants grow.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New lesson' })).toHaveAttribute(
      'href',
      '/courses/c-1/lessons/new',
    );

    const groups = screen
      .getAllByRole('heading', { level: 2 })
      .map((h) => h.textContent);
    expect(groups.slice(0, 3)).toEqual([
      '1. Light',
      '2. Roots',
      'Other lessons',
    ]);
    const light = screen.getByRole('region', { name: '1. Light' });
    expect(
      within(light).getByRole('link', { name: 'Photosynthesis' }),
    ).toHaveAttribute('href', '/lessons/l-1');
    expect(within(light).getByText('Changes requested')).toBeInTheDocument();
    expect(within(light).getByText('Edited 20 Dec')).toBeInTheDocument();
    expect(
      await within(light).findByText('Indexed · 3 chunks'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Other lessons' })).getByText(
        'Archived',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Try a search' }),
    ).toBeInTheDocument();
  });

  it('shows a student only lessons and topics', async () => {
    serve({ lessons: [publishedLesson()] });
    renderDetail('STUDENT');

    expect(
      await screen.findByRole('link', { name: 'Photosynthesis' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Lessons',
      'Topics',
    ]);
    expect(screen.getByText('1 lesson · 2 topics')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'New lesson' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Try a search' })).toBeNull();
    expect(screen.queryByText(/Edited/)).toBeNull();
  });

  it('asks staff for a topic before the first lesson', async () => {
    serve({
      courses: [course({ topics: [], description: null })],
      lessons: [],
    });
    renderDetail();

    expect(
      await screen.findByText('Add a topic before creating a lesson.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'New lesson' })).toBeNull();
  });

  it('keeps the selected tab in the URL', async () => {
    serve();
    const { router } = renderDetail('TEACHER', '/courses/c-1?tab=students');

    expect(
      await screen.findByRole('tab', { name: 'Students' }),
    ).toHaveAttribute('aria-selected', 'true');
    await openTab('Lessons');
    expect(router.state.location.search).toBe('');
    await openTab('Topics');
    expect(router.state.location.search).toBe('?tab=topics');
  });

  it('shows class progress in the Progress tab', async () => {
    serve();
    server.use(
      http.get('*/api/courses/c-1/progress', () =>
        HttpResponse.json(courseProgress()),
      ),
    );
    renderDetail('TEACHER', '/courses/c-1?tab=progress');

    expect(
      await screen.findByRole('tab', { name: 'Progress' }),
    ).toHaveAttribute('aria-selected', 'true');
    expect(
      await screen.findByRole('table', { name: 'Mastery by topic' }),
    ).toBeInTheDocument();
  });

  it('adds, edits and deletes topics', async () => {
    const renamed = course({
      topics: [{ id: 'tp-1', name: 'Sunlight', position: 1 }],
    });
    serve({ courses: [course(), course(), renamed] });
    const requests: { method: string; path: string; body: unknown }[] = [];
    server.use(
      http.all('*/api/:area/:id*', async ({ request }) => {
        if (request.method === 'GET') {
          return undefined;
        }
        const text = await request.text();
        requests.push({
          method: request.method,
          path: new URL(request.url).pathname,
          body: text ? JSON.parse(text) : null,
        });
        return HttpResponse.json({});
      }),
    );
    renderDetail('TEACHER', '/courses/c-1?tab=topics');

    const add = await screen.findByRole('button', { name: 'Add topic' });
    expect(add).toBeDisabled();
    await userEvent.type(
      screen.getByRole('textbox', { name: /New topic name/ }),
      ' Soil ',
    );
    await userEvent.click(add);
    expect(
      await screen.findByRole('textbox', { name: /New topic name/ }),
    ).toHaveValue('');

    await userEvent.click(screen.getByRole('button', { name: 'Edit Light' }));
    const form = screen.getByRole('form', { name: 'Edit Light' });
    const name = within(form).getByRole('textbox', { name: /Topic name/ });
    await userEvent.clear(name);
    await userEvent.type(name, 'Sunlight');
    await userEvent.click(
      within(form).getByRole('button', { name: 'Save topic' }),
    );
    expect(await screen.findByText('1. Sunlight')).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole('button', { name: 'Delete Sunlight' }),
    );

    expect(requests).toEqual([
      {
        method: 'POST',
        path: '/api/courses/c-1/topics',
        body: { name: 'Soil' },
      },
      {
        method: 'PUT',
        path: '/api/topics/tp-1',
        body: { name: 'Sunlight', position: 1 },
      },
      { method: 'DELETE', path: '/api/topics/tp-1', body: null },
    ]);
  });

  it('cancels a topic edit and shows a topic error', async () => {
    serve();
    server.use(
      http.delete('*/api/topics/tp-2', () =>
        HttpResponse.json(
          { code: 'X', message: 'Topic in use' },
          { status: 409 },
        ),
      ),
    );
    renderDetail('TEACHER', '/courses/c-1?tab=topics');

    await userEvent.click(
      await screen.findByRole('button', { name: 'Edit Roots' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('form', { name: 'Edit Roots' })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Delete Roots' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Topic in use');
  });

  it('shows topics read-only for an archived course', async () => {
    serve({ courses: [course({ status: 'ARCHIVED' })] });
    renderDetail('TEACHER', '/courses/c-1?tab=topics');

    expect(await screen.findByText('1. Light')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add topic' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit Light' })).toBeNull();
  });

  it('shows the empty topic state', async () => {
    serve({ courses: [course({ topics: [] })] });
    renderDetail('STUDENT', '/courses/c-1?tab=topics');

    expect(
      await screen.findByText('Topics for this course will appear here.'),
    ).toBeInTheDocument();
  });

  it('finds, enrolls and removes students', async () => {
    serve({ students: [[sam], [sam, ria], [sam]] });
    let enrolled: unknown;
    let removed = '';
    server.use(
      http.get('*/api/courses/c-1/student-search', ({ request }) =>
        new URL(request.url).searchParams.get('q') === 'zzz'
          ? HttpResponse.json([])
          : HttpResponse.json([sam, ria]),
      ),
      http.post('*/api/courses/c-1/enrollments', async ({ request }) => {
        enrolled = await request.json();
        return HttpResponse.json({ courseId: 'c-1', studentId: 's-2' });
      }),
      http.delete('*/api/courses/c-1/enrollments/:studentId', ({ params }) => {
        removed = String(params['studentId']);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderDetail('TEACHER', '/courses/c-1?tab=students');

    const query = await screen.findByRole('textbox', {
      name: /Student name or username/,
    });
    await userEvent.type(query, 'zzz');
    await userEvent.click(
      screen.getByRole('button', { name: 'Find students' }),
    );
    expect(await screen.findByText('No matching students')).toBeInTheDocument();

    await userEvent.clear(query);
    await userEvent.type(query, 'student');
    await userEvent.click(
      screen.getByRole('button', { name: 'Find students' }),
    );
    const matches = await screen.findByRole('list', {
      name: 'Matching students',
    });
    expect(
      within(matches).getByRole('button', { name: 'Enroll Sam Student' }),
    ).toHaveTextContent('Enrolled');
    expect(
      within(matches).getByRole('button', { name: 'Enroll Sam Student' }),
    ).toBeDisabled();
    await userEvent.click(
      within(matches).getByRole('button', { name: 'Enroll Ria Student' }),
    );

    const enrolledList = screen.getByRole('list', {
      name: 'Enrolled students',
    });
    expect(
      await within(enrolledList).findByText('Ria Student'),
    ).toBeInTheDocument();
    expect(enrolled).toEqual({ studentId: 's-2' });

    await userEvent.click(
      screen.getByRole('button', { name: 'Remove Ria Student' }),
    );
    expect(removed).toBe('s-2');
    expect(
      await within(
        screen.getByRole('list', { name: 'Enrolled students' }),
      ).findByText('Sam Student'),
    ).toBeInTheDocument();
  });

  it('shows the empty and error states for students', async () => {
    serve({ students: [[]] });
    server.use(
      http.get('*/api/courses/c-1/student-search', () =>
        HttpResponse.json(
          { code: 'X', message: 'Search failed' },
          { status: 500 },
        ),
      ),
    );
    renderDetail('TEACHER', '/courses/c-1?tab=students');

    expect(
      await screen.findByText('Enrolled students will appear here.'),
    ).toBeInTheDocument();
    await userEvent.type(
      screen.getByRole('textbox', { name: /Student name/ }),
      'sam',
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Find students' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Search failed');
  });

  it('searches published lessons and keeps the query in the URL', async () => {
    serve();
    let calls = 0;
    server.use(
      http.post('*/api/content-search', async ({ request }) => {
        calls += 1;
        const { query } = (await request.json()) as { query: string };
        return HttpResponse.json(
          query === 'nothing'
            ? []
            : [
                {
                  chunkId: 'k-1',
                  lessonId: 'l-1',
                  lessonTitle: 'Photosynthesis',
                  topicId: 'tp-1',
                  text: 'Plants use light',
                  score: 0.8123,
                },
              ],
        );
      }),
    );
    const { router } = renderDetail();

    const box = await screen.findByRole('textbox', {
      name: /Search published lessons/,
    });
    await userEvent.type(box, 'light');
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));

    const results = screen.getByRole('region', { name: 'Try a search' });
    expect(await within(results).findByText('Score 0.812')).toBeInTheDocument();
    expect(
      within(results).getByRole('heading', { name: 'Photosynthesis' }),
    ).toBeInTheDocument();
    expect(router.state.location.search).toBe('?search=light');
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
    await within(results).findByText('Score 0.812');
    expect(calls).toBe(2);

    await userEvent.clear(box);
    await userEvent.type(box, 'nothing');
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('No matching passages')).toBeInTheDocument();
  });

  it('shows errors with a working retry', async () => {
    let calls = 0;
    server.use(
      http.get('*/api/courses/c-1', () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              { code: 'NOT_FOUND', message: 'Course not found' },
              { status: 404 },
            )
          : HttpResponse.json(course());
      }),
      http.get('*/api/courses/c-1/lessons', () =>
        HttpResponse.json(
          { code: 'X', message: 'Lessons failed' },
          { status: 500 },
        ),
      ),
      http.get('*/api/courses/c-1/students', () => HttpResponse.json([])),
    );
    renderDetail();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Course not found',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Lessons failed',
    );
  });
});
