import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { AiCall, AiUsageRow } from '../../api/models';
import { pageOf } from '../../test/fixtures';
import { server } from '../../test/server';
import { demoUser, renderRoutes } from '../../test/session';
import { AdminAiUsagePage } from './AdminAiUsagePage';

const usageRows: AiUsageRow[] = [
  {
    feature: 'CHAT',
    calls: 1250,
    failures: 3,
    promptTokens: 48200,
    completionTokens: 9100,
    p50LatencyMs: 820,
    p95LatencyMs: 2140,
  },
  {
    feature: 'GRADING',
    calls: 40,
    failures: 0,
    promptTokens: 12000,
    completionTokens: 3000,
    p50LatencyMs: 1500,
    p95LatencyMs: 3100,
  },
];

const call = (overrides: Partial<AiCall> = {}): AiCall => ({
  id: 'call-1',
  feature: 'CHAT',
  promptVersion: 'chat-v1',
  provider: 'fake',
  model: 'fake-chat',
  userId: null,
  promptTokens: 120,
  completionTokens: 40,
  latencyMs: 1234,
  outcome: 'OK',
  error: null,
  createdAt: '2026-12-20T10:00:00Z',
  ...overrides,
});

function serve() {
  const usageQueries: URLSearchParams[] = [];
  const callQueries: URLSearchParams[] = [];
  server.use(
    http.get('*/api/ai/usage', ({ request }) => {
      usageQueries.push(new URL(request.url).searchParams);
      return HttpResponse.json(usageRows);
    }),
    http.get('*/api/ai/calls', ({ request }) => {
      const params = new URL(request.url).searchParams;
      callQueries.push(params);
      const calls = [
        call(),
        call({ id: 'call-2', feature: 'GRADING', outcome: 'TIMEOUT' }),
      ].filter(
        (item) =>
          !params.get('outcome') || item.outcome === params.get('outcome'),
      );
      return HttpResponse.json(pageOf(calls));
    }),
  );
  return { usageQueries, callQueries };
}

function renderPage(path = '/admin/ai-usage') {
  return renderRoutes(
    [{ path: '/admin/ai-usage', element: <AdminAiUsagePage /> }],
    {
      user: demoUser('ADMIN'),
      initialEntries: [path],
    },
  );
}

describe('AdminAiUsagePage', () => {
  it('shows usage by feature with formatted numbers and recent calls', async () => {
    serve();
    renderPage();

    const usage = await screen.findByRole('table', {
      name: 'Usage by feature',
    });
    const chat = within(
      within(usage)
        .getByRole('rowheader', { name: 'Tutor chat' })
        .closest('tr') as HTMLElement,
    );
    expect(chat.getAllByRole('cell').map((cell) => cell.textContent)).toEqual([
      '1,250',
      '3',
      '48,200',
      '9,100',
      '820',
      '2,140',
    ]);
    expect(chat.getByText('3').closest('[data-tone]')).toHaveAttribute(
      'data-tone',
      'error',
    );

    const calls = await screen.findByRole('table', { name: 'Recent calls' });
    expect(
      within(calls).getAllByText('fake-chat', { selector: 'code' }),
    ).toHaveLength(2);
    expect(
      within(calls).getByText('Timeout').closest('[data-tone]'),
    ).toHaveAttribute('data-tone', 'warning');
    expect(within(calls).getAllByText('1,234')).toHaveLength(2);
  });

  it('applies a date range from the URL and rejects a reversed range', async () => {
    const api = serve();
    const { router } = renderPage();

    await screen.findByRole('table', { name: 'Usage by feature' });
    expect(api.usageQueries.at(-1)?.toString()).toBe('');
    await userEvent.type(screen.getByLabelText('From (UTC)'), '2026-12-10');
    await userEvent.type(screen.getByLabelText('To (UTC)'), '2026-12-01');
    await userEvent.click(
      screen.getByRole('button', { name: 'Apply date range' }),
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The start date must be on or before the end date.',
    );

    await userEvent.clear(screen.getByLabelText('To (UTC)'));
    await userEvent.type(screen.getByLabelText('To (UTC)'), '2026-12-20');
    await userEvent.click(
      screen.getByRole('button', { name: 'Apply date range' }),
    );

    await waitFor(() =>
      expect(router.state.location.search).toBe(
        '?from=2026-12-10&to=2026-12-20',
      ),
    );
    expect(screen.queryByRole('alert')).toBeNull();
    await waitFor(() =>
      expect(api.usageQueries.at(-1)?.get('from')).toBe('2026-12-10T00:00:00Z'),
    );
    expect(api.usageQueries.at(-1)?.get('to')).toBe(
      '2026-12-20T23:59:59.999999Z',
    );
  });

  it('resets the date inputs when the user goes back', async () => {
    serve();
    const { router } = renderPage();

    await screen.findByRole('table', { name: 'Usage by feature' });
    await userEvent.type(screen.getByLabelText('From (UTC)'), '2026-12-10');
    await userEvent.click(
      screen.getByRole('button', { name: 'Apply date range' }),
    );
    await waitFor(() =>
      expect(router.state.location.search).toBe('?from=2026-12-10'),
    );
    await act(() => router.navigate(-1));

    await waitFor(() =>
      expect(screen.getByLabelText('From (UTC)')).toHaveValue(''),
    );
  });

  it('filters recent calls through the URL', async () => {
    const api = serve();
    const { router } = renderPage('/admin/ai-usage?feature=GRADING');

    expect(
      await screen.findByRole('table', { name: 'Recent calls' }),
    ).toBeInTheDocument();
    expect(api.callQueries.at(-1)?.get('feature')).toBe('GRADING');
    expect(screen.getByRole('combobox', { name: 'Feature' })).toHaveTextContent(
      'Grading',
    );
    await userEvent.click(screen.getByRole('combobox', { name: 'Outcome' }));
    await userEvent.click(
      await screen.findByRole('option', { name: 'Timeout' }),
    );

    await waitFor(() =>
      expect(router.state.location.search).toBe(
        '?feature=GRADING&outcome=TIMEOUT',
      ),
    );
    await waitFor(() =>
      expect(api.callQueries.at(-1)?.get('outcome')).toBe('TIMEOUT'),
    );
  });

  it('shows empty and error states with retry', async () => {
    serve();
    server.use(
      http.get('*/api/ai/usage', () => HttpResponse.json([])),
      http.get('*/api/ai/calls', () => HttpResponse.json(pageOf([]))),
    );
    const { unmount } = renderPage();
    expect(
      await screen.findByText('No usage in this range'),
    ).toBeInTheDocument();
    expect(await screen.findByText('No matching calls')).toBeInTheDocument();
    unmount();

    let usageCalls = 0;
    server.use(
      http.get('*/api/ai/usage', () => {
        usageCalls += 1;
        return usageCalls === 1
          ? HttpResponse.json(
              { code: 'ERROR', message: 'Usage is down.' },
              { status: 500 },
            )
          : HttpResponse.json(usageRows);
      }),
      http.get('*/api/ai/calls', () =>
        HttpResponse.json(
          { code: 'ERROR', message: 'Calls are down.' },
          { status: 500 },
        ),
      ),
    );
    renderPage();
    expect(await screen.findByText('Usage is down.')).toBeInTheDocument();
    expect(await screen.findByText('Calls are down.')).toBeInTheDocument();
    await userEvent.click(
      within(
        screen.getByRole('region', { name: 'Usage by feature' }),
      ).getByRole('button', { name: 'Retry' }),
    );
    expect(
      await screen.findByRole('table', { name: 'Usage by feature' }),
    ).toBeInTheDocument();
  });
});
