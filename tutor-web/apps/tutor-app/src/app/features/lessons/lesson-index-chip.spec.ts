import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ContentApi, LessonIndexStatus } from '@tutor-web/api';
import { of, Subject, throwError } from 'rxjs';
import { LessonIndexChip } from './lesson-index-chip';

const indexing: LessonIndexStatus = {
  lessonId: 'l',
  version: 1,
  status: 'INDEXING',
  chunkCount: 0,
  indexedAt: null,
  error: null,
};
const indexed: LessonIndexStatus = {
  ...indexing,
  status: 'INDEXED',
  chunkCount: 14,
  indexedAt: '2026-11-28T00:00:00Z',
};
const failed: LessonIndexStatus = {
  ...indexing,
  status: 'FAILED',
  error: 'Try again later',
};

function render(status: LessonIndexStatus) {
  const api = {
    indexStatus: vi.fn().mockReturnValue(of(status)),
    reindex: vi.fn().mockReturnValue(of(null)),
  };
  TestBed.configureTestingModule({
    providers: [{ provide: ContentApi, useValue: api }],
  });
  const fixture = TestBed.createComponent(LessonIndexChip);
  fixture.componentRef.setInput('lessonId', 'l');
  fixture.componentRef.setInput('publishedVersion', status.version);
  const element = fixture.nativeElement as HTMLElement;
  fixture.detectChanges();
  return { fixture, api, element };
}

async function advance(
  fixture: ComponentFixture<LessonIndexChip>,
  time: number,
) {
  await vi.advanceTimersByTimeAsync(time);
  fixture.detectChanges();
}

describe('LessonIndexChip', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('shows Not indexed for a draft without polling', async () => {
    const { fixture, api, element } = render({
      ...indexing,
      version: null,
      status: 'NOT_INDEXED',
    });
    await advance(fixture, 0);
    expect(element.textContent).toContain('Not indexed');
    await advance(fixture, 4_000);
    expect(api.indexStatus).toHaveBeenCalledExactlyOnceWith('l');
  });

  it('polls a published lesson through queueing and indexing, then stops', async () => {
    const { fixture, api, element } = render({
      ...indexing,
      status: 'NOT_INDEXED',
    });
    await advance(fixture, 0);
    expect(element.textContent).toContain('Not indexed');

    api.indexStatus.mockReturnValue(of(indexing));
    await advance(fixture, 1_999);
    expect(api.indexStatus).toHaveBeenCalledTimes(1);
    await advance(fixture, 1);
    expect(element.textContent).toContain('Indexing');
    expect(element.querySelector('mat-progress-spinner')).not.toBeNull();

    api.indexStatus.mockReturnValue(of(indexed));
    await advance(fixture, 2_000);
    expect(element.textContent).toMatch(/Indexed · 14\s+chunks/);
    await advance(fixture, 4_000);
    expect(api.indexStatus).toHaveBeenCalledTimes(3);
  });

  it('shows the failure tooltip and retry progress, including a queued retry', async () => {
    const { fixture, api, element } = render(failed);
    await advance(fixture, 0);
    const retry = element.querySelector('button');
    expect(element.textContent).toContain('Indexing failed');
    expect(retry?.getAttribute('ng-reflect-message')).not.toBe(
      'Indexing failed',
    );
    const description = retry?.getAttribute('aria-describedby');
    expect(
      description && document.getElementById(description)?.textContent,
    ).toBe('Try again later');

    retry?.click();
    fixture.detectChanges();
    await advance(fixture, 2_000);
    expect(api.reindex).toHaveBeenCalledExactlyOnceWith('l');
    expect(element.querySelector('mat-progress-spinner')).not.toBeNull();

    api.indexStatus.mockReturnValue(of(indexed));
    await advance(fixture, 2_000);
    expect(element.textContent).toContain('Indexed');
  });

  it('restores a persistent failure at the polling deadline', async () => {
    const { fixture, element } = render(failed);
    await advance(fixture, 0);
    element.querySelector('button')?.click();
    fixture.detectChanges();
    await advance(fixture, 120_000);
    expect(element.textContent).toContain('Indexing failed');
    expect(element.querySelector('mat-progress-spinner')).toBeNull();
  });

  it('stops at two minutes and cancels an in-flight poll', async () => {
    const { fixture, api } = render(indexing);
    const pending = new Subject<LessonIndexStatus>();
    await advance(fixture, 0);
    api.indexStatus.mockReturnValue(pending);
    await advance(fixture, 2_000);
    expect(pending.observed).toBe(true);
    await advance(fixture, 118_000);
    expect(pending.observed).toBe(false);
    await advance(fixture, 2_000);
    expect(api.indexStatus).toHaveBeenCalledTimes(2);
  });

  it('stops polling on destruction', async () => {
    const { fixture, api } = render(indexing);
    await advance(fixture, 0);
    fixture.destroy();
    await vi.advanceTimersByTimeAsync(4_000);
    expect(api.indexStatus).toHaveBeenCalledTimes(1);
  });

  it('displays and retries an HTTP failure', async () => {
    const { fixture, api, element } = render(indexing);
    api.indexStatus.mockReturnValueOnce(
      throwError(() => ({
        status: 503,
        code: 'UNAVAILABLE',
        message: 'Index status unavailable',
      })),
    );
    await advance(fixture, 0);
    expect(element.querySelector('tp-error-banner')?.textContent).toContain(
      'Index status unavailable',
    );
    element
      .querySelector('tp-error-banner button')
      ?.dispatchEvent(new MouseEvent('click'));
    fixture.detectChanges();
    await advance(fixture, 0);
    expect(element.querySelector('mat-progress-spinner')).not.toBeNull();
  });
});
