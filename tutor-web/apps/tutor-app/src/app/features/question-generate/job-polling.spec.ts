import { NEVER, of } from 'rxjs';
import { job } from '../questions/question-test-data';
import { pollJob } from './job-polling';

describe('pollJob', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('polls the same job every two seconds and stops at the terminal response', async () => {
    const running = { ...job, status: 'RUNNING' as const };
    const done = { ...job, status: 'DONE' as const, createdCount: 2 };
    const fetch = vi
      .fn()
      .mockReturnValueOnce(of(running))
      .mockReturnValueOnce(of(done));
    const changes = vi.fn();
    const complete = vi.fn();
    pollJob(job, fetch).subscribe({ next: changes, complete });
    await vi.advanceTimersByTimeAsync(1_999);
    expect(fetch).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(6_001);
    expect(fetch.mock.calls).toEqual([[job.id], [job.id]]);
    expect(changes.mock.calls).toEqual([[job], [running], [done]]);
    expect(complete).toHaveBeenCalledOnce();
  });

  it('times out at three minutes even when an HTTP request remains in progress', async () => {
    const changes = vi.fn();
    const complete = vi.fn();
    const fetch = vi.fn().mockReturnValue(NEVER);
    pollJob(job, fetch).subscribe({ next: changes, complete });
    await vi.advanceTimersByTimeAsync(180_000);
    expect(changes.mock.calls).toEqual([[job], [null]]);
    expect(fetch).toHaveBeenCalledOnce();
    expect(complete).toHaveBeenCalledOnce();
  });
});
