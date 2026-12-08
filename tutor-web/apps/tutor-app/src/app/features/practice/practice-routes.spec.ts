import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { PracticeApi, Role } from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import { of } from 'rxjs';
import { draft, grade, practice } from './practice-test-data';
import { PracticeList } from './practice-list';
import { PracticeResults } from './practice-results';
import { practiceRoutes } from './practice.routes';
import { WritingBoardPage } from './writing-board-page';

@Component({ template: 'No access', selector: 'tp-practice-test-forbidden' })
class ForbiddenStub {}

function setup(role: Role = 'STUDENT') {
  const open = vi.fn().mockReturnValue({ afterClosed: () => of(practice()) });
  const inProgress = {
    ...practice(),
    mode: 'ASSIGNED',
    dueAt: '2026-12-04T12:00:00Z',
  };
  const waiting = {
    ...practice({ ...draft, status: 'GRADING_FAILED' }),
    id: 'waiting',
    title: 'Waiting practice',
  };
  const done = {
    ...practice({ ...draft, grade, status: 'GRADED' }),
    id: 'done',
    title: 'Graded practice',
  };
  const api = {
    list: vi
      .fn()
      .mockReturnValue(
        of({ page: 0, totalPages: 1, content: [inProgress, waiting, done] }),
      ),
    session: vi.fn().mockReturnValue(of(inProgress)),
    accessToken: vi.fn().mockReturnValue(of('student-token')),
    saveDraft: vi
      .fn()
      .mockReturnValue(of({ draftSavedAt: '2026-11-30T10:00:00Z' })),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: 'practice', children: practiceRoutes },
        { path: 'forbidden', component: ForbiddenStub },
      ]),
      { provide: PracticeApi, useValue: api },
      {
        provide: AuthService,
        useValue: {
          whenReady: () => of(true),
          role: signal(role),
          accessToken: api.accessToken,
        },
      },
      { provide: MatDialog, useValue: { open } },
    ],
  });
  return { api, open };
}

describe('practice routes', () => {
  it('groups assigned, pending and graded sessions and starts a new board from the dialog', async () => {
    const { api, open } = setup();
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/practice', PracticeList);
    await harness.fixture.whenStable();
    const content = harness.routeNativeElement;
    expect(
      content?.querySelector('section[aria-label="In progress"]')?.textContent,
    ).toContain('Assigned');
    expect(
      content?.querySelector('section[aria-label="In progress"]')?.textContent,
    ).toContain('Dec 4, 2026');
    expect(
      content
        ?.querySelector('section[aria-label="Waiting for grades"] a')
        ?.getAttribute('href'),
    ).toBe('/practice/waiting/results');
    expect(
      content?.querySelector('section[aria-label="Done"] a')?.textContent,
    ).toContain('Graded practice');
    const progress = content?.querySelector(
      'section[aria-label="Done"] [role="meter"]',
    );
    expect(progress?.getAttribute('aria-valuenow')).toBe('1');
    expect(progress?.getAttribute('aria-valuemax')).toBe('1');
    expect(
      content?.querySelector('section[aria-label="In progress"] tp-status-chip')
        ?.textContent,
    ).toContain('In progress');
    expect(
      content?.querySelector('section[aria-label="Done"] .row-action')
        ?.textContent,
    ).toContain('Results');
    content?.querySelector<HTMLButtonElement>('tp-page-header button')?.click();
    await harness.fixture.whenStable();
    expect(open).toHaveBeenCalledOnce();
    expect(TestBed.inject(Router).url).toBe('/practice/session');
    expect(api.session).toHaveBeenCalledWith('session');
  });

  it('loads a board through its course session URL and flushes drafts when leaving', async () => {
    const { api } = setup();
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/practice/session', WritingBoardPage);
    await harness.fixture.whenStable();
    const textarea = harness.routeNativeElement?.querySelector('textarea');
    if (!textarea) throw new Error('Expected a writing board');
    textarea.value = 'Chlorophyll absorbs light energy.';
    textarea.dispatchEvent(new Event('input'));
    await harness.navigateByUrl('/practice', PracticeList);
    expect(api.saveDraft).toHaveBeenCalledExactlyOnceWith(draft.id, {
      draftText: textarea.value,
      selectedOption: null,
    });
  });

  it('allows tutors to open results and restricts student drafting routes', async () => {
    setup('TUTOR');
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/practice/session/results', PracticeResults);
    await harness.navigateByUrl('/practice/session', ForbiddenStub);
    expect(TestBed.inject(Router).url).toBe('/forbidden');
  });
});
