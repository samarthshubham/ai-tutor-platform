import { of, Subject, throwError } from 'rxjs';
import { gradeUpdates } from './grade-updates';
import { draft, grade, practice } from './practice-test-data';

const pending = practice({ ...draft, status: 'GRADING' });
const complete = practice({ ...draft, status: 'GRADED', grade });

describe('gradeUpdates', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('refreshes on stream messages and unsubscribes after the last grade', () => {
    const stream = new Subject();
    const read = vi
      .fn()
      .mockReturnValueOnce(of(pending))
      .mockReturnValueOnce(of(complete));
    const next = vi.fn();
    const subscription = gradeUpdates(stream, read).subscribe(next);
    stream.next({ event: 'attempt-graded' });
    stream.next({ event: 'session-graded' });
    expect(next.mock.calls).toEqual([[pending], [complete]]);
    expect(subscription.closed).toBe(true);
    expect(stream.observed).toBe(false);
  });

  it('keeps a quiet stream open while waiting for a grade', async () => {
    const stream = new Subject();
    const read = vi.fn(() => of(complete));
    const next = vi.fn();
    const subscription = gradeUpdates(stream, read).subscribe(next);

    await vi.advanceTimersByTimeAsync(35_000);

    expect(read).not.toHaveBeenCalled();
    expect(stream.observed).toBe(true);
    stream.next({ event: 'attempt-graded' });
    expect(next).toHaveBeenCalledExactlyOnceWith(complete);
    expect(subscription.closed).toBe(true);
  });

  it('polls after the stream closes while grades are pending', async () => {
    const stream = new Subject();
    const read = vi.fn(() => of(complete));
    const next = vi.fn();
    const subscription = gradeUpdates(stream, read).subscribe(next);

    stream.complete();
    await vi.advanceTimersByTimeAsync(4999);
    expect(read).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);

    expect(next).toHaveBeenCalledExactlyOnceWith(complete);
    expect(subscription.closed).toBe(true);
  });

  it('polls every five seconds after a stream error and stops on completion', async () => {
    const read = vi
      .fn()
      .mockReturnValueOnce(of(pending))
      .mockReturnValueOnce(of(complete));
    const next = vi.fn();
    const subscription = gradeUpdates(
      throwError(() => Error('Offline')),
      read,
    ).subscribe(next);
    await vi.advanceTimersByTimeAsync(4999);
    expect(read).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5001);
    expect(next.mock.calls).toEqual([[pending], [complete]]);
    expect(subscription.closed).toBe(true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(read).toHaveBeenCalledTimes(2);
  });
});
