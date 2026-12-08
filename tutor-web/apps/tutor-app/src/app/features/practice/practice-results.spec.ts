import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { PracticeApi, PracticeAttempt, Role } from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import { of } from 'rxjs';
import { draft, grade, item, practice } from './practice-test-data';
import { PracticeResults } from './practice-results';

async function render(
  role: Role,
  attempt: PracticeAttempt = {
    ...draft,
    status: 'GRADED',
    grade,
    answerText: 'Through stomata.',
  },
) {
  const initial = practice(attempt);
  initial.items[0] = {
    ...initial.items[0],
    question: {
      ...item.question,
      referenceAnswer: 'Carbon dioxide enters via leaf pores.',
    },
  };
  const session = vi.fn(() => of(initial));
  const regrade = vi.fn(() => of({ ...attempt, status: 'GRADING' as const }));
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: {
          paramMap: of(convertToParamMap({ sessionId: initial.id })),
        },
      },
      { provide: PracticeApi, useValue: { session, regrade } },
      { provide: AuthService, useValue: { role: signal(role) } },
    ],
  });
  const fixture = TestBed.createComponent(PracticeResults);
  await fixture.whenStable();
  fixture.detectChanges();
  return {
    element: fixture.nativeElement as HTMLElement,
    fixture,
    regrade,
    session,
  };
}

describe('PracticeResults', () => {
  it('shows the grade, criterion scores and feedback to the student', async () => {
    const { element } = await render('STUDENT');
    expect(element.textContent).toContain('Average score 75%');
    expect(element.textContent).toContain('AI graded');
    expect(element.textContent).toContain(grade.feedback);
    expect(element.textContent).toContain('1 / 2');
    expect(element.textContent).not.toContain('Reference answer');
    expect(element.textContent).not.toContain('Override grade');
  });

  it('shows the reference answer and override action to the tutor', async () => {
    const { element } = await render('TUTOR');
    expect(element.textContent).toContain('Reference answer');
    expect(element.textContent).toContain('Override grade');
  });

  it('retries a failed grade and reloads the session', async () => {
    const failed = { ...draft, status: 'GRADING_FAILED' as const };
    const { element, fixture, regrade, session } = await render(
      'TUTOR',
      failed,
    );
    session.mockReturnValueOnce(
      of(practice({ ...draft, status: 'GRADED', grade })),
    );
    const retry = Array.from(element.querySelectorAll('button')).find(
      (button) => button.textContent.trim() === 'Retry grading',
    );

    expect(retry).toBeDefined();
    retry?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(regrade).toHaveBeenCalledExactlyOnceWith(failed.id);
    expect(session).toHaveBeenCalledTimes(2);
    expect(element.textContent).toContain('Average score 75%');
    expect(element.textContent).not.toContain('Retry grading');
  });

  it('summarises the score and puts the answer beside the feedback', async () => {
    const { element } = await render('STUDENT');
    expect(element.querySelector('.ring')?.getAttribute('aria-label')).toBe(
      'Average score 75%',
    );
    expect(element.textContent).toContain('1 graded');
    expect(
      element.querySelector('tp-grade-details [answer]')?.textContent,
    ).toContain('Through stomata.');
  });

  it('shows the answer on its own while a grade is pending', async () => {
    const { element } = await render('STUDENT', {
      ...draft,
      status: 'GRADING',
      answerText: 'Through stomata.',
    });
    expect(element.querySelector('tp-grade-details')).toBeNull();
    expect(element.querySelector('.answer-bubble')?.textContent).toContain(
      'Through stomata.',
    );
    expect(element.textContent).toContain('Your answer');
  });
});
