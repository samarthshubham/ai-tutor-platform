import { act, renderHook, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { grade, practiceSession, writtenItem } from '../../test/fixtures';
import { server } from '../../test/server';
import { GRADE_POLL_INTERVAL, useGradeUpdates } from './use-grade-updates';

const grading = practiceSession({
  items: [writtenItem({ status: 'GRADING' })],
});
const graded = practiceSession({
  items: [writtenItem({ status: 'GRADED', grade: grade() })],
});

function serve(events: () => Response, sessions = [graded]) {
  let reads = 0;
  let streams = 0;
  server.use(
    http.get('*/api/practice-sessions/s-1/events', () => {
      streams += 1;
      return events();
    }),
    http.get('*/api/practice-sessions/s-1', () => {
      const next = sessions[Math.min(reads, sessions.length - 1)];
      reads += 1;
      return HttpResponse.json(next);
    }),
  );
  return { reads: () => reads, streams: () => streams };
}

function sse(...chunks: string[]) {
  const encoder = new TextEncoder();
  return new HttpResponse(
    new ReadableStream({
      start(controller) {
        chunks.forEach((chunk) => controller.enqueue(encoder.encode(chunk)));
        controller.close();
      },
    }),
    { headers: { 'Content-Type': 'text/event-stream' } },
  );
}

describe('useGradeUpdates', () => {
  afterEach(() => vi.useRealTimers());

  it('does nothing while no answer is grading', () => {
    const api = serve(() => sse());
    const onSession = vi.fn();
    renderHook(() => useGradeUpdates('s-1', false, onSession));

    expect(api.streams()).toBe(0);
    expect(onSession).not.toHaveBeenCalled();
  });

  it('reloads the session for each stream event and stops once graded', async () => {
    const api = serve(() =>
      sse(
        'event: grade\ndata: {"attemptId":"a-1","status":"GRADED","score":75}\n\n',
      ),
    );
    const onSession = vi.fn();
    renderHook(() => useGradeUpdates('s-1', true, onSession));

    await waitFor(() => expect(onSession).toHaveBeenCalledWith(graded));
    expect(api.reads()).toBe(1);
  });

  it('polls until graded when the stream fails, and stops when unmounted', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const api = serve(() => HttpResponse.error(), [grading, graded]);
    const onSession = vi.fn();
    const { unmount } = renderHook(() =>
      useGradeUpdates('s-1', true, onSession),
    );

    await waitFor(() => expect(api.streams()).toBe(1));
    await act(() => vi.advanceTimersByTimeAsync(GRADE_POLL_INTERVAL));
    expect(onSession).toHaveBeenLastCalledWith(grading);
    await act(() => vi.advanceTimersByTimeAsync(GRADE_POLL_INTERVAL));
    expect(onSession).toHaveBeenLastCalledWith(graded);
    await act(() => vi.advanceTimersByTimeAsync(GRADE_POLL_INTERVAL * 2));
    expect(api.reads()).toBe(2);
    unmount();
  });

  it('stops polling when unmounted while a poll read is in flight', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let release: () => void = () => undefined;
    let reads = 0;
    server.use(
      http.get('*/api/practice-sessions/s-1/events', () =>
        HttpResponse.error(),
      ),
      http.get('*/api/practice-sessions/s-1', async () => {
        reads += 1;
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return HttpResponse.json(grading);
      }),
    );
    const { unmount } = renderHook(() => useGradeUpdates('s-1', true, vi.fn()));

    await act(() => vi.advanceTimersByTimeAsync(GRADE_POLL_INTERVAL));
    await waitFor(() => expect(reads).toBe(1));
    unmount();
    release();
    await act(() => vi.advanceTimersByTimeAsync(GRADE_POLL_INTERVAL * 3));

    expect(reads).toBe(1);
  });

  it('keeps polling after a failed read', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let reads = 0;
    server.use(
      http.get('*/api/practice-sessions/s-1/events', () => sse()),
      http.get('*/api/practice-sessions/s-1', () => {
        reads += 1;
        return reads === 1
          ? HttpResponse.json(
              { code: 'ERROR', message: 'Down.' },
              { status: 500 },
            )
          : HttpResponse.json(graded);
      }),
    );
    const onSession = vi.fn();
    const { unmount } = renderHook(() =>
      useGradeUpdates('s-1', true, onSession),
    );

    await act(() => vi.advanceTimersByTimeAsync(GRADE_POLL_INTERVAL));
    expect(onSession).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(GRADE_POLL_INTERVAL));
    expect(onSession).toHaveBeenCalledWith(graded);
    unmount();
  });
});
