import { MatDialog } from '@angular/material/dialog';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PracticeApi } from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import { of, Subject, throwError } from 'rxjs';
import { WritingBoard } from './writing-board';
import { draft, grade, item, practice } from './practice-test-data';

function render(initial = practice()) {
  const stream = new Subject();
  const graded = {
    ...draft,
    status: 'GRADED' as const,
    grade,
    answerText: 'Through stomata.',
  };
  const api = {
    saveDraft: vi
      .fn()
      .mockReturnValue(of({ draftSavedAt: '2026-11-30T10:00:00Z' })),
    submitAll: vi.fn().mockReturnValue(of(practice(graded))),
    submit: vi
      .fn()
      .mockReturnValue(of({ ...graded, status: 'GRADING', grade: null })),
    session: vi.fn().mockReturnValue(of(practice(graded))),
    events: vi.fn().mockReturnValue(stream),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: PracticeApi, useValue: api },
      {
        provide: AuthService,
        useValue: { accessToken: () => of('student-token') },
      },
    ],
  });
  const fixture = TestBed.createComponent(WritingBoard);
  fixture.componentRef.setInput('initial', initial);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  const button = (label: string) =>
    Array.from(element.querySelectorAll('button')).find((candidate) =>
      candidate.textContent?.trim().startsWith(label),
    );
  return { fixture, element, api, stream, button };
}

describe('WritingBoard', () => {
  it('loads a draft, exposes live save feedback and keeps staff material out of the board', () => {
    const initial = practice({
      ...draft,
      draftSavedAt: grade.gradedAt,
      draftText: 'Two words',
    });
    initial.items[0] = {
      ...initial.items[0],
      question: {
        ...item.question,
        referenceAnswer: 'Staff-only answer',
        rubric: grade.perCriterion ?? [],
      },
    };
    const { element } = render(initial);
    expect(element.querySelector('textarea')?.value).toBe('Two words');
    const liveText = Array.from(
      element.querySelectorAll('[aria-live="polite"]'),
    ).map((child) => child.textContent);
    expect(liveText).toEqual(
      expect.arrayContaining([
        expect.stringContaining('2 words'),
        expect.stringContaining('Saved'),
      ]),
    );
    expect(element.textContent).not.toContain('Staff-only answer');
    expect(element.textContent).not.toContain('Describes diffusion');
    expect(element.querySelector('button[aria-current="step"]')).toBeTruthy();
  });

  it('flushes the draft before submitting and aborts the live stream on teardown', async () => {
    const { fixture, element, api, stream, button } = render();
    const field = element.querySelector('textarea');
    if (!field) throw new Error('Expected a written answer field');
    field.value = 'Through stomata.';
    field.dispatchEvent(new Event('input'));
    button('Submit answer')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.submit).toHaveBeenCalledExactlyOnceWith(draft.id, {
      draftText: field.value,
      selectedOption: null,
    });
    expect(element.textContent).toContain('Grading…');
    expect(api.events).toHaveBeenCalledWith('session', 'student-token');
    expect(stream.observed).toBe(true);
    fixture.destroy();
    expect(stream.observed).toBe(false);
  });

  it('asks for confirmation if navigation would discard unsaved text', async () => {
    const { fixture, element, api } = render();
    const confirm = vi
      .spyOn(TestBed.inject(MatDialog), 'open')
      .mockReturnValue({
        afterClosed: () => of(false),
      } as never);
    api.saveDraft.mockReturnValue(throwError(() => Error('Offline')));
    const field = element.querySelector('textarea');
    if (!field) throw new Error('Expected a written answer field');
    field.value = 'Keep this answer.';
    field.dispatchEvent(new Event('input'));
    expect(await fixture.componentInstance.canLeave()).toBe(false);
    fixture.detectChanges();
    expect(confirm).toHaveBeenCalledOnce();
    expect(field.value).toBe('Keep this answer.');
    expect(element.textContent).toContain('Not saved.');
    confirm.mockReturnValue({ afterClosed: () => of(true) } as never);
    expect(await fixture.componentInstance.canLeave()).toBe(true);
    confirm.mockRestore();
  });

  it('saves on question switch and uses the selected choice when submitting', async () => {
    const initial = practice();
    const choiceItem = {
      ...item,
      position: 2,
      attempt: { ...draft, id: 'choice' },
      question: {
        ...item.question,
        type: 'MCQ' as const,
        options: ['Oxygen', 'Carbon dioxide'],
      },
    };
    initial.items.push(choiceItem);
    const { fixture, element, api, button } = render(initial);
    const field = element.querySelector('textarea');
    if (!field) throw new Error('Expected a written answer field');
    const answer = 'The gas diffuses through stomata.';
    field.value = answer;
    field.dispatchEvent(new Event('input'));
    button('Question 2')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.saveDraft).toHaveBeenCalledWith(draft.id, {
      draftText: answer,
      selectedOption: null,
    });
    const choice = element.querySelectorAll<HTMLInputElement>(
      'input[type="radio"]',
    )[1];
    choice.click();
    const graded = {
      ...choiceItem.attempt,
      status: 'GRADED' as const,
      selectedOption: 1,
      grade: { ...grade, score: 100, source: 'AUTO' as const },
    };
    api.submit.mockReturnValue(of(graded));
    api.session.mockReturnValue(
      of({
        ...initial,
        items: [
          initial.items[0],
          {
            ...choiceItem,
            attempt: graded,
            question: { ...choiceItem.question, correctOption: 1 },
          },
        ],
      }),
    );
    button('Submit answer')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.submit).toHaveBeenCalledWith('choice', {
      draftText: null,
      selectedOption: 1,
    });
    expect(element.textContent).toContain('Correct option: Carbon dioxide');
    expect(element.textContent).toContain('Automatically graded');
  });

  it('saves when the browser hides the board and submits all remaining drafts', async () => {
    const { fixture, element, api, button } = render();
    const field = element.querySelector('textarea');
    if (!field) throw new Error('Expected a written answer field');
    field.value = 'A leaf absorbs light.';
    field.dispatchEvent(new Event('input'));
    const visibility = vi
      .spyOn(document, 'visibilityState', 'get')
      .mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    await fixture.whenStable();
    expect(api.saveDraft).toHaveBeenCalledOnce();
    visibility.mockRestore();
    button('Submit all')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.submitAll).toHaveBeenCalledExactlyOnceWith('session');
    expect(element.textContent).toContain(grade.feedback);
  });

  it('shows a scheduling conflict while keeping a persisted draft available', async () => {
    const { fixture, element, api, button } = render();
    api.submit.mockReturnValue(
      throwError(() => ({
        status: 409,
        code: 'CONFLICT',
        message: 'Already submitted',
      })),
    );
    api.session.mockReturnValue(
      of(
        practice({
          ...draft,
          status: 'GRADING_FAILED',
          answerText: 'The saved answer.',
        }),
      ),
    );
    button('Submit answer')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.textContent).toContain('Already submitted');
    expect(element.textContent).toContain('The saved answer.');
    expect(element.textContent).toContain('Grading failed');
  });

  it('shows answered progress, the question type and a Previous action', async () => {
    const initial = practice();
    initial.items.push({
      ...item,
      position: 2,
      attempt: { ...draft, id: 'second', status: 'GRADED', grade },
    });
    const { fixture, element, button } = render(initial);
    expect(element.textContent).toContain('1 of 2 answered');
    expect(element.querySelector('.question-type')?.textContent).toContain(
      'Short answer',
    );
    expect(button('Previous')).toBeUndefined();
    button('Question 2')?.click();
    fixture.detectChanges();
    expect(element.querySelector('tp-grade-details')).not.toBeNull();
    button('Question 1')?.click();
    fixture.detectChanges();
    expect(button('Previous')).toBeUndefined();
  });
});
