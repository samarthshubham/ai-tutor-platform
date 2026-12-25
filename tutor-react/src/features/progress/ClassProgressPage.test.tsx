import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { Course, Role } from '../../api/models';
import { course, courseProgress, pageOf } from '../../test/fixtures';
import { server } from '../../test/server';
import { demoUser, renderRoutes } from '../../test/session';
import { ClassProgressPage } from './ClassProgressPage';

function serve(
  courses: Course[] = [course(), course({ id: 'c-2', title: 'Earth Science' })],
) {
  server.use(
    http.get('*/api/courses', () => HttpResponse.json(pageOf(courses))),
    http.get('*/api/courses/c-1', () => HttpResponse.json(course())),
    http.get('*/api/courses/c-1/progress', () =>
      HttpResponse.json(courseProgress()),
    ),
    http.get('*/api/courses/c-2/progress', () =>
      HttpResponse.json(
        courseProgress({
          courseId: 'c-2',
          students: 0,
          topics: [],
          studentSummaries: [],
        }),
      ),
    ),
  );
}

function renderPage(path: string, role: Role = 'TEACHER') {
  return renderRoutes(
    [
      { path: '/class-progress', element: <ClassProgressPage /> },
      { path: '/courses/:courseId/progress', element: <ClassProgressPage /> },
      { path: '/students/:studentId', element: <h1>Student page</h1> },
    ],
    { user: demoUser(role), initialEntries: [path] },
  );
}

const bodyRows = (name: string) =>
  within(screen.getByRole('table', { name })).getAllByRole('row').slice(1);

describe('ClassProgressPage', () => {
  it('summarises the class, ranks students who need attention and sorts the student table', async () => {
    serve();
    const { router } = renderPage('/courses/c-1/progress');

    expect(
      await screen.findByRole('heading', { name: 'Class progress' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Plant Science')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Back to course' }),
    ).toHaveAttribute('href', '/courses/c-1');
    expect(await screen.findByText('55%')).toBeInTheDocument();
    expect(screen.getByText('Need help').nextSibling).toHaveTextContent('1');

    const topics = bodyRows('Mastery by topic');
    expect(topics[0]).toHaveTextContent('Light30%2');
    expect(
      screen.getByRole('meter', { name: 'Light average mastery' }),
    ).toHaveAttribute('aria-valuenow', '30');

    const attention = screen.getByRole('region', { name: 'Needs attention' });
    const names = within(attention)
      .getAllByRole('listitem')
      .map((item) => item.textContent);
    expect(names[0]).toContain('Sam Student');
    expect(names[1]).toContain('Ada Able');
    expect(names).toHaveLength(2);

    expect(bodyRows('Enrolled students').map((row) => row.textContent)).toEqual(
      [
        expect.stringContaining('Ada Able'),
        expect.stringContaining('Ben New'),
        expect.stringContaining('Sam Student'),
      ],
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Average mastery' }),
    );
    expect(
      within(
        screen.getByRole('table', { name: 'Enrolled students' }),
      ).getByRole('columnheader', { name: 'Average mastery' }),
    ).toHaveAttribute('aria-sort', 'descending');
    expect(bodyRows('Enrolled students')[0]).toHaveTextContent('Ada Able');
    await userEvent.click(
      screen.getByRole('button', { name: 'Average mastery' }),
    );
    expect(bodyRows('Enrolled students')[0]).toHaveTextContent('Ben New');
    await userEvent.click(screen.getByRole('button', { name: 'Last active' }));
    expect(bodyRows('Enrolled students')[0]).toHaveTextContent('Ada Able');
    await userEvent.click(
      screen.getByRole('button', { name: 'Graded attempts' }),
    );
    expect(bodyRows('Enrolled students')[0]).toHaveTextContent('Ada Able');
    expect(bodyRows('Enrolled students')[2]).toHaveTextContent(
      'No graded activity',
    );

    await userEvent.click(
      within(attention).getByRole('link', { name: 'Sam Student' }),
    );
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/students/st-1'),
    );
    expect(router.state.location.search).toBe('?courseId=c-1');
  });

  it('lets an admin pick a course without student links and shows empty tables', async () => {
    serve();
    renderPage('/class-progress', 'ADMIN');

    expect(
      await screen.findByText('Where the class is strong and who needs help.'),
    ).toBeInTheDocument();
    await screen.findByRole('table', { name: 'Enrolled students' });
    expect(screen.queryByRole('link', { name: 'Sam Student' })).toBeNull();
    await userEvent.click(screen.getByRole('combobox', { name: 'Course' }));
    await userEvent.click(
      await screen.findByRole('option', { name: 'Earth Science' }),
    );

    expect(await screen.findByText('No assessed topics')).toBeInTheDocument();
    expect(screen.getByText('No enrolled students')).toBeInTheDocument();
    expect(
      screen.getByText('Students appear here once a grade has been recorded.'),
    ).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('shows the empty state without courses and errors with retry', async () => {
    serve([]);
    const { unmount } = renderPage('/class-progress');
    expect(await screen.findByText('No courses yet')).toBeInTheDocument();
    unmount();

    server.use(
      http.get('*/api/courses/c-1/progress', () =>
        HttpResponse.json({ code: 'ERROR', message: 'Down.' }, { status: 500 }),
      ),
    );
    const second = renderPage('/courses/c-1/progress');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    second.unmount();

    server.use(
      http.get('*/api/courses/c-1', () =>
        HttpResponse.json(
          { code: 'NOT_FOUND', message: 'Not found.' },
          { status: 404 },
        ),
      ),
      http.get('*/api/courses', () =>
        HttpResponse.json({ code: 'ERROR', message: 'Down.' }, { status: 500 }),
      ),
    );
    const third = renderPage('/courses/c-1/progress');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    third.unmount();
    renderPage('/class-progress');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
