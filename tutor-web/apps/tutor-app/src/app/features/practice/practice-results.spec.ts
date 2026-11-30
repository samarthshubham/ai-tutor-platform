import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { PracticeApi, Role } from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import { of } from 'rxjs';
import { draft, grade, item, practice } from './practice-test-data';
import { PracticeResults } from './practice-results';

async function render(role: Role) {
  const initial = practice({
    ...draft,
    status: 'GRADED',
    grade,
    answerText: 'Through stomata.',
  });
  initial.items[0] = {
    ...initial.items[0],
    question: {
      ...item.question,
      referenceAnswer: 'Carbon dioxide enters via leaf pores.',
    },
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: {
          paramMap: of(convertToParamMap({ sessionId: initial.id })),
        },
      },
      { provide: PracticeApi, useValue: { session: () => of(initial) } },
      { provide: AuthService, useValue: { role: signal(role) } },
    ],
  });
  const fixture = TestBed.createComponent(PracticeResults);
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('PracticeResults', () => {
  it('shows the grade, criterion scores and feedback to the student', async () => {
    const element = await render('STUDENT');
    expect(element.textContent).toContain('Average score 75%');
    expect(element.textContent).toContain('AI graded');
    expect(element.textContent).toContain(grade.feedback);
    expect(element.textContent).toContain('1 / 2');
    expect(element.textContent).not.toContain('Reference answer');
    expect(element.textContent).not.toContain('Override grade');
  });

  it('shows the reference answer and override action to the tutor', async () => {
    const element = await render('TUTOR');
    expect(element.textContent).toContain('Reference answer');
    expect(element.textContent).toContain('Override grade');
  });
});
