import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { StaffLesson } from '../../api/models';
import { course, itemAt, pageOf, staffLesson } from '../../test/fixtures';
import { server } from '../../test/server';
import { demoUser, renderRoutes } from '../../test/session';
import { AdminReviewPage } from './AdminReviewPage';

function renderReview(path = '/admin/review') {
  return renderRoutes(
    [{ path: '/admin/review', element: <AdminReviewPage /> }],
    {
      user: demoUser('ADMIN'),
      initialEntries: [path],
    },
  );
}

function serveQueue(...queues: StaffLesson[][]) {
  let call = 0;
  server.use(
    http.get('*/api/lessons', ({ request }) => {
      const page = Number(new URL(request.url).searchParams.get('page'));
      const lessons = queues[Math.min(call, queues.length - 1)] ?? [];
      call += 1;
      return HttpResponse.json(
        pageOf(lessons, { page, totalPages: page > 0 ? page + 1 : 1 }),
      );
    }),
    http.get('*/api/courses/c-1', () => HttpResponse.json(course())),
    http.get('*/api/courses/c-2', () =>
      HttpResponse.json(
        { code: 'NOT_FOUND', message: 'Gone' },
        { status: 404 },
      ),
    ),
  );
}

const inReview = staffLesson({
  status: 'IN_REVIEW',
  bodyMarkdown: 'Plants use light',
});

describe('AdminReviewPage', () => {
  it('lists lessons with course, topic, author and word count', async () => {
    serveQueue([
      inReview,
      staffLesson({
        id: 'l-2',
        courseId: 'c-2',
        title: 'Orphan lesson',
        status: 'IN_REVIEW',
        bodyMarkdown: 'One',
      }),
    ]);
    renderReview();

    const cards = await screen.findAllByTestId('review-card');
    const first = itemAt(cards, 0);
    const second = itemAt(cards, 1);
    expect(screen.getByText('2 waiting')).toBeInTheDocument();
    expect(
      await within(first).findByText(
        'Plant Science · Light · Tara Teacher · Sent Dec 20, 2026',
      ),
    ).toBeInTheDocument();
    expect(within(first).getByText('3 words')).toBeInTheDocument();
    expect(within(first).getByRole('link', { name: 'Read' })).toHaveAttribute(
      'href',
      '/lessons/l-1',
    );
    expect(within(second).getByText('Sent Dec 20, 2026')).toBeInTheDocument();
    expect(within(second).getByText('1 word')).toBeInTheDocument();
  });

  it('publishes a lesson and refreshes the queue', async () => {
    serveQueue([inReview], []);
    let published = 0;
    server.use(
      http.post('*/api/lessons/l-1/publish', () => {
        published += 1;
        return HttpResponse.json(staffLesson({ status: 'PUBLISHED' }));
      }),
    );
    renderReview();

    const card = await screen.findByTestId('review-card');
    await userEvent.click(
      within(card).getByRole('button', { name: 'Publish' }),
    );

    expect(published).toBe(1);
    expect(
      await screen.findByRole('heading', { name: 'No lessons to review' }),
    ).toBeInTheDocument();
  });

  it('returns to the first page after an action on a later page', async () => {
    serveQueue([inReview], []);
    server.use(
      http.post('*/api/lessons/l-1/publish', () =>
        HttpResponse.json(staffLesson({ status: 'PUBLISHED' })),
      ),
    );
    const { router } = renderReview('/admin/review?page=1');

    const card = await screen.findByTestId('review-card');
    await userEvent.click(
      within(card).getByRole('button', { name: 'Publish' }),
    );

    expect(
      await screen.findByRole('heading', { name: 'No lessons to review' }),
    ).toBeInTheDocument();
    expect(router.state.location.search).toBe('');
  });

  it('shows a loading error with a working retry', async () => {
    let calls = 0;
    server.use(
      http.get('*/api/lessons', () => {
        calls += 1;
        return calls === 1
          ? HttpResponse.json(
              { code: 'X', message: 'Queue failed' },
              { status: 500 },
            )
          : HttpResponse.json(pageOf([]));
      }),
    );
    renderReview();

    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading review queue…',
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Queue failed');
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('0 waiting')).toBeInTheDocument();
  });
});
