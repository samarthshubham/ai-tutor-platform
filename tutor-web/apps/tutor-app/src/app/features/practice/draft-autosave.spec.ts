import { TestBed } from '@angular/core/testing';
import { DraftAnswer, PracticeApi } from '@tutor-web/api';
import { of, Subject, throwError } from 'rxjs';
import { DraftAutosave } from './draft-autosave';
import { draft } from './practice-test-data';

const timestamp = { draftSavedAt: '2026-11-30T09:01:00Z' };
const answer = (draftText: string): DraftAnswer => ({
  draftText,
  selectedOption: null,
});

function setup() {
  const saveDraft = vi.fn().mockReturnValue(of(timestamp));
  TestBed.configureTestingModule({
    providers: [
      DraftAutosave,
      { provide: PracticeApi, useValue: { saveDraft } },
    ],
  });
  const service = TestBed.inject(DraftAutosave);
  service.register(draft);
  return { service, saveDraft };
}

describe('DraftAutosave', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('debounces edits for 1500 ms', async () => {
    const { service, saveDraft } = setup();
    service.edit(draft.id, answer('Gas moves'));
    await vi.advanceTimersByTimeAsync(1000);
    service.edit(draft.id, answer('Gas moves into the leaf.'));
    await vi.advanceTimersByTimeAsync(1499);
    expect(saveDraft).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(saveDraft).toHaveBeenCalledExactlyOnceWith(
      draft.id,
      answer('Gas moves into the leaf.'),
    );
    expect(service.state(draft.id)?.savedAt()).toBe(timestamp.draftSavedAt);
  });

  it('sends only the latest queued edit after the outstanding save finishes', async () => {
    const { service, saveDraft } = setup();
    const response = new Subject<typeof timestamp>();
    saveDraft.mockReturnValueOnce(response);
    service.edit(draft.id, answer('First'));
    const pending = service.flush(draft.id);
    service.edit(draft.id, answer('Second'));
    service.edit(draft.id, answer('Third'));
    await vi.advanceTimersByTimeAsync(1500);
    expect(saveDraft).toHaveBeenCalledTimes(1);
    response.next(timestamp);
    expect(await pending).toBe(true);
    expect(saveDraft.mock.calls).toEqual([
      [draft.id, answer('First')],
      [draft.id, answer('Third')],
    ]);
  });

  it('keeps failed text and retries the latest value', async () => {
    const { service, saveDraft } = setup();
    saveDraft.mockReturnValueOnce(throwError(() => Error('Offline')));
    const response = answer('Carbon dioxide diffuses through pores.');
    service.edit(draft.id, response);
    expect(await service.flush(draft.id)).toBe(false);
    expect(service.hasUnsaved()).toBe(true);
    expect(service.state(draft.id)?.failed()).toBe(true);
    expect(service.state(draft.id)?.answer).toEqual(response);
    expect(await service.flush(draft.id)).toBe(true);
    expect(service.state(draft.id)?.failed()).toBe(false);
    expect(service.hasUnsaved()).toBe(false);
  });
});
