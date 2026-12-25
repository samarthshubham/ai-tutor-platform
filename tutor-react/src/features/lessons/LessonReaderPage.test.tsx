import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { Lesson, Role } from '../../api/models';
import { recordRequests } from '../../test/api';
import { indexStatus, publishedLesson, staffLesson } from '../../test/fixtures';
import { server } from '../../test/server';
import { demoUser, renderRoutes } from '../../test/session';
import { LessonReaderPage } from './LessonReaderPage';

function serveLesson(lesson: Lesson) {
  server.use(
    http.get('*/api/lessons/l-1', () => HttpResponse.json(lesson)),
    http.get('*/api/lessons/l-1/index-status', () =>
      HttpResponse.json(indexStatus({ status: 'NOT_INDEXED', version: null })),
    ),
  );
}

function renderReader(role: Role = 'TEACHER') {
  return renderRoutes(
    [
      { path: '/lessons/:lessonId', element: <LessonReaderPage /> },
      { path: '/lessons/:lessonId/edit', element: <h1>Editor</h1> },
      { path: '/courses/:courseId', element: <h1>Course page</h1> },
    ],
    { user: demoUser(role), initialEntries: ['/lessons/l-1'] },
  );
}

describe('LessonReaderPage', () => {
  it('renders the lesson for a student without the staff bar', async () => {
    serveLesson(publishedLesson());
    renderReader('STUDENT');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Photosynthesis' }),
    ).toBeInTheDocument();
    expect(screen.getByText('1 min read')).toBeInTheDocument();
    expect(
      within(screen.getByRole('article')).getByRole('heading', {
        name: 'Plants use light',
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Staff view' })).toBeNull();
    await userEvent.click(screen.getByRole('link', { name: 'Back to course' }));
    expect(
      screen.getByRole('heading', { name: 'Course page' }),
    ).toBeInTheDocument();
  });

  it('has no course link for a tutor', async () => {
    serveLesson(publishedLesson());
    renderReader('TUTOR');

    expect(
      await screen.findByRole('heading', { name: 'Photosynthesis' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Back to course' })).toBeNull();
  });

  it('shows the staff bar, reviewer comment and submits a draft', async () => {
    serveLesson(staffLesson({ reviewComment: 'Add an example.' }));
    renderReader('TEACHER');

    const bar = await screen.findByRole('region', { name: 'Staff view' });
    expect(within(bar).getByText('Changes requested')).toBeInTheDocument();
    expect(await within(bar).findByText('Not indexed')).toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: 'Reviewer comment' }),
    ).toHaveTextContent('Add an example.');
    expect(
      within(bar).getByRole('link', { name: 'Edit draft' }),
    ).toHaveAttribute('href', '/lessons/l-1/edit');

    server.use(
      http.post('*/api/lessons/l-1/submit', () =>
        HttpResponse.json(staffLesson({ status: 'IN_REVIEW' })),
      ),
    );
    await userEvent.click(
      within(bar).getByRole('button', { name: 'Submit for review' }),
    );
    expect(await within(bar).findByText('In review')).toBeInTheDocument();
    expect(
      within(bar).queryByRole('button', { name: 'Submit for review' }),
    ).toBeNull();
  });

  it('lets a teacher revise a published lesson', async () => {
    serveLesson(staffLesson({ status: 'PUBLISHED', publishedVersion: 1 }));
    renderReader('TEACHER');
    const revise = await screen.findByRole('button', { name: 'Revise lesson' });
    const requests = recordRequests(() =>
      HttpResponse.json(staffLesson({ publishedVersion: 1 })),
    );

    await userEvent.click(revise);

    expect(requests[0]?.path).toBe('/api/lessons/l-1/revise');
    expect(
      await screen.findByRole('button', { name: 'Submit for review' }),
    ).toBeInTheDocument();
  });

  it('lets an admin publish a lesson in review', async () => {
    serveLesson(staffLesson({ status: 'IN_REVIEW' }));
    renderReader('ADMIN');
    server.use(
      http.post('*/api/lessons/l-1/publish', () =>
        HttpResponse.json(
          staffLesson({ status: 'PUBLISHED', publishedVersion: 1 }),
        ),
      ),
    );

    await userEvent.click(
      await screen.findByRole('button', { name: 'Publish' }),
    );

    expect(await screen.findByText('Published')).toBeInTheDocument();
  });

  it('sends a lesson back with the reviewer comment', async () => {
    serveLesson(staffLesson({ status: 'IN_REVIEW' }));
    renderReader('ADMIN');
    const requestChanges = await screen.findByRole('button', {
      name: 'Request changes',
    });
    const requests = recordRequests(() =>
      HttpResponse.json(staffLesson({ reviewComment: 'Add an example.' })),
    );

    await userEvent.click(requestChanges);
    const dialog = screen.getByRole('dialog', { name: 'Request changes' });
    await userEvent.type(
      within(dialog).getByRole('textbox', { name: /Reviewer comment/ }),
      'Add an example.',
    );
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Send back' }),
    );

    expect(requests[0]).toMatchObject({
      method: 'POST',
      path: '/api/lessons/l-1/request-changes',
      body: { comment: 'Add an example.' },
    });
    expect(await screen.findByText('Changes requested')).toBeInTheDocument();
  });

  it('shows a failed action with retry', async () => {
    serveLesson(staffLesson());
    renderReader('TEACHER');
    let calls = 0;
    server.use(
      http.post('*/api/lessons/l-1/archive', () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              { code: 'X', message: 'Archive failed' },
              { status: 409 },
            )
          : HttpResponse.json(staffLesson({ status: 'ARCHIVED' }));
      }),
    );

    await userEvent.click(
      await screen.findByRole('button', { name: 'Archive lesson' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Archive failed',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Archived')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Archive lesson' })).toBeNull();
  });

  it('shows a loading error with a working retry', async () => {
    let calls = 0;
    server.use(
      http.get('*/api/lessons/l-1', () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              { code: 'NOT_FOUND', message: 'Lesson not found' },
              { status: 404 },
            )
          : HttpResponse.json(publishedLesson());
      }),
    );
    renderReader('STUDENT');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Lesson not found',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(
      await screen.findByRole('heading', { name: 'Photosynthesis' }),
    ).toBeInTheDocument();
  });
});
