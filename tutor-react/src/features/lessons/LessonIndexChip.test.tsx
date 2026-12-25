import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { indexStatus } from '../../test/fixtures';
import { renderWithTheme } from '../../test/render';
import { server } from '../../test/server';
import { SessionProviders } from '../../test/session';
import type { LessonIndexStatus } from '../../api/models';
import { LessonIndexChip } from './LessonIndexChip';

function serveStatuses(...statuses: (LessonIndexStatus | 'error')[]) {
  let call = 0;
  server.use(
    http.get('*/api/lessons/l-1/index-status', () => {
      const next = statuses[Math.min(call, statuses.length - 1)];
      call += 1;
      return next === 'error' || next === undefined
        ? HttpResponse.json(
            { code: 'X', message: 'Index down' },
            { status: 500 },
          )
        : HttpResponse.json(next);
    }),
  );
  return () => call;
}

function renderChip(publishedVersion: number | null = 1) {
  renderWithTheme(
    <SessionProviders>
      <LessonIndexChip lessonId="l-1" publishedVersion={publishedVersion} />
    </SessionProviders>,
  );
}

async function advance(ms: number) {
  await act(() => vi.advanceTimersByTimeAsync(ms));
}

describe('LessonIndexChip', () => {
  afterEach(() => vi.useRealTimers());

  it('shows the indexed chunk count', async () => {
    serveStatuses(indexStatus({ chunkCount: 1 }));
    renderChip();

    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading index status…',
    );
    expect(await screen.findByText('Indexed · 1 chunk')).toBeInTheDocument();
  });

  it('shows a draft as not indexed without polling', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const calls = serveStatuses(
      indexStatus({ status: 'NOT_INDEXED', version: null, chunkCount: 0 }),
    );
    renderChip(null);

    expect(await screen.findByText('Not indexed')).toBeInTheDocument();
    await advance(5_000);
    expect(calls()).toBe(1);
  });

  it('polls while indexing until the lesson is indexed', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    serveStatuses(
      indexStatus({ status: 'NOT_INDEXED', chunkCount: 0 }),
      indexStatus({ status: 'INDEXING', chunkCount: 0 }),
      indexStatus({ chunkCount: 4 }),
    );
    renderChip();

    expect(await screen.findByText('Not indexed')).toBeInTheDocument();
    await advance(2_000);
    expect(await screen.findByText('Indexing')).toBeInTheDocument();
    await advance(2_000);
    expect(await screen.findByText('Indexed · 4 chunks')).toBeInTheDocument();
  });

  it('stops polling after the time limit', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const calls = serveStatuses(indexStatus({ status: 'INDEXING' }));
    renderChip();

    expect(await screen.findByText('Indexing')).toBeInTheDocument();
    await advance(130_000);
    const afterLimit = calls();
    await advance(10_000);
    expect(calls()).toBe(afterLimit);
  });

  it('reindexes a failed lesson and hides the old failure until a worker takes it', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const failed = indexStatus({ status: 'FAILED', error: 'Model offline' });
    serveStatuses(failed, failed, failed, indexStatus({ chunkCount: 2 }));
    let reindexed = 0;
    server.use(
      http.post('*/api/lessons/l-1/reindex', () => {
        reindexed += 1;
        return new HttpResponse(null, { status: 202 });
      }),
    );
    renderChip();

    expect(await screen.findByText('Indexing failed')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reindex' }));

    expect(reindexed).toBe(1);
    expect(await screen.findByText('Indexing')).toBeInTheDocument();
    await advance(2_000);
    expect(screen.getByText('Indexing')).toBeInTheDocument();
    await advance(2_000);
    expect(await screen.findByText('Indexed · 2 chunks')).toBeInTheDocument();
  });

  it('shows a reindex error with retry', async () => {
    serveStatuses(indexStatus({ status: 'FAILED', error: 'Model offline' }));
    server.use(
      http.post('*/api/lessons/l-1/reindex', () =>
        HttpResponse.json(
          { code: 'X', message: 'Reindex refused' },
          { status: 409 },
        ),
      ),
    );
    renderChip();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Reindex' }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Reindex refused',
    );
  });

  it('shows a status error with a working retry', async () => {
    serveStatuses('error', indexStatus());
    renderChip();

    expect(await screen.findByRole('alert')).toHaveTextContent('Index down');
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Indexed · 3 chunks')).toBeInTheDocument();
  });
});
