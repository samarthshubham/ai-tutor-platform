import { TestBed } from '@angular/core/testing';
import { AiCall, AiOpsApi, AiUsageRow, ApiError, Page } from '@tutor-web/api';
import { Observable, of, Subject, throwError } from 'rxjs';
import { AdminAiUsage } from './admin-ai-usage';

const TOTAL: AiUsageRow = {
  feature: 'GRADING',
  calls: 24,
  failures: 3,
  promptTokens: 680,
  completionTokens: 370,
  p50LatencyMs: 173,
  p95LatencyMs: 459,
};

const CALL: AiCall = {
  id: 'grading-call',
  feature: 'GRADING',
  outcome: 'TIMEOUT',
  provider: 'fake',
  model: 'fake',
  userId: null,
  promptVersion: 'grading.v1',
  promptTokens: null,
  completionTokens: null,
  error: null,
  latencyMs: 930,
  createdAt: '2026-09-07T10:23:14Z',
};

const FAILURE: ApiError = {
  status: 500,
  code: 'INTERNAL_ERROR',
  message: 'Cannot load usage.',
};

function callPage(page = 0, content = [CALL]): Page<AiCall> {
  return {
    content,
    page,
    size: 20,
    totalElements: content.length ? 49 : 0,
    totalPages: 3,
  };
}

describe('AdminAiUsage', () => {
  async function render(
    totals: Observable<AiUsageRow[]> = of([TOTAL]),
    recent: Observable<Page<AiCall>> = of(callPage()),
  ) {
    const usage = vi.fn().mockReturnValue(totals);
    const calls = vi.fn().mockReturnValue(recent);
    TestBed.configureTestingModule({
      providers: [{ provide: AiOpsApi, useValue: { usage, calls } }],
    });
    const fixture = TestBed.createComponent(AdminAiUsage);
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement, usage, calls };
  }

  it('shows loading while each request is pending and displays empty results', async () => {
    const totals = new Subject<AiUsageRow[]>();
    const recent = new Subject<Page<AiCall>>();
    const { fixture, el } = await render(totals, recent);
    expect(el.querySelectorAll('tp-loading')).toHaveLength(2);
    totals.next([]);
    recent.next(callPage(0, []));
    fixture.detectChanges();
    const empty = Array.from(el.querySelectorAll('tp-empty-state')).map(
      (state) => state.textContent,
    );
    expect(empty[0]).toContain('No usage in this range');
    expect(empty[1]).toContain('No matching calls');
  });

  it('renders totals and recent calls, pages, and resets the page when filters change', async () => {
    const { fixture, el, calls } = await render();
    expect(
      el.querySelector('.filter-bar form[aria-label="Usage date range"]'),
    ).not.toBeNull();
    expect(
      el.querySelector('.filter-bar [aria-label="Recent calls filters"]'),
    ).not.toBeNull();
    expect(
      el
        .querySelector(
          '#usage-title + div td.numeric tp-status-chip[data-tone="error"]',
        )
        ?.textContent?.trim(),
    ).toBe('3');
    expect(
      el.querySelector('table[aria-labelledby="usage-title"] tbody')
        ?.textContent,
    ).toContain('459');
    expect(
      el.querySelector('table[aria-labelledby="calls-title"] tbody')
        ?.textContent,
    ).toContain('Timeout');
    el.querySelector<HTMLButtonElement>(
      'button[aria-label="Next page"]',
    )?.click();
    expect(calls).toHaveBeenLastCalledWith({
      feature: undefined,
      outcome: undefined,
      page: 1,
      size: 20,
    });

    fixture.componentInstance['filters'].setValue({
      feature: 'GRADING',
      outcome: 'TIMEOUT',
    });
    expect(calls).toHaveBeenLastCalledWith({
      feature: 'GRADING',
      outcome: 'TIMEOUT',
      page: 0,
      size: 20,
    });
  });

  it('applies UTC bounds and shows the error with a retry that keeps the range', async () => {
    const { fixture, el, usage, calls } = await render();
    usage.mockReturnValueOnce(throwError(() => FAILURE));
    fixture.componentInstance['dates'].setValue({
      from: '2026-09-07',
      to: '2026-09-09',
    });
    el.querySelector('form')?.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    const range = {
      from: '2026-09-07T00:00:00Z',
      to: '2026-09-09T23:59:59.999999Z',
    };
    expect(usage).toHaveBeenLastCalledWith(range);
    expect(el.querySelector('tp-error-banner')?.textContent).toContain(
      'Cannot load usage.',
    );
    expect(
      el.querySelector('table[aria-labelledby="calls-title"]'),
    ).not.toBeNull();
    el.querySelector('tp-error-banner button')?.dispatchEvent(
      new Event('click'),
    );
    expect(usage).toHaveBeenLastCalledWith(range);
    expect(calls).toHaveBeenCalledTimes(1);
  });

  it('displays recent call errors independently from usage totals', async () => {
    const { el } = await render(
      of([TOTAL]),
      throwError(() => FAILURE),
    );
    expect(
      el.querySelector(
        'section[aria-labelledby="calls-title"] tp-error-banner',
      ),
    ).not.toBeNull();
    expect(
      el.querySelector('table[aria-labelledby="usage-title"]'),
    ).not.toBeNull();
  });
});
