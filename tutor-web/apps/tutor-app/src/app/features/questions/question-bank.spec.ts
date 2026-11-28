import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CourseApi, QuestionApi, QuestionFilters, Role } from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import { of } from 'rxjs';
import { QuestionBank } from './question-bank';
import { page, question } from './question-test-data';

function render(role: Role, courseStatus = 'ACTIVE') {
  let current = question;
  const list = vi.fn((query: QuestionFilters) =>
    of(page(!query.status || query.status === current.status ? [current] : [])),
  );
  const review = vi.fn(() => {
    current = { ...current, status: 'APPROVED' };
    return of(current);
  });
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: { role: signal(role) } },
      { provide: QuestionApi, useValue: { list, review } },
      {
        provide: CourseApi,
        useValue: {
          list: () =>
            of(
              page([
                {
                  id: question.courseId,
                  title: 'Plant science',
                  status: courseStatus,
                  topics: [{ id: question.topicId, name: 'Roots' }],
                },
              ]),
            ),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(QuestionBank);
  const element = fixture.nativeElement as HTMLElement;
  const select = (label: string, value: string) => {
    const input = Array.from(element.querySelectorAll('mat-form-field'))
      .find((field) => field.querySelector('mat-label')?.textContent === label)
      ?.querySelector('select');
    if (!input) throw new Error(`Missing filter ${label}`);
    input.value = value;
    input.dispatchEvent(new Event('change'));
  };
  const counts = () =>
    Array.from(element.querySelectorAll('select option'))
      .filter((option) =>
        ['DRAFT', 'APPROVED'].includes((option as HTMLOptionElement).value),
      )
      .map((option) => option.textContent?.trim());
  return { fixture, element, list, select, counts };
}

describe('QuestionBank', () => {
  it('combines the filters, resets topic on course change and refreshes counts in place', async () => {
    const { fixture, element, list, select, counts } = render('TEACHER');
    await fixture.whenStable();
    expect(counts()).toEqual(['Draft (1)', 'Approved (0)']);
    select('Course', question.courseId);
    await fixture.whenStable();
    select('Topic', question.topicId);
    select('Type', 'MCQ');
    select('Source', 'AI');
    await fixture.whenStable();
    expect(list).toHaveBeenCalledWith(
      expect.objectContaining({
        courseId: question.courseId,
        topicId: question.topicId,
        type: 'MCQ',
        source: 'AI',
        page: 0,
      }),
    );
    const card = element.querySelector('tp-question-card');
    Array.from(element.querySelectorAll('button'))
      .find((button) => button.textContent?.trim() === 'Approve')
      ?.click();
    await fixture.whenStable();
    expect(element.querySelector('tp-question-card')).toBe(card);
    expect(card?.textContent).toContain('Approved');
    expect(counts()).toEqual(['Draft (0)', 'Approved (1)']);
    select('Course', '');
    await fixture.whenStable();
    expect(list).toHaveBeenCalledWith(
      expect.objectContaining({ courseId: '', topicId: '' }),
    );
  });

  it('does not show create or generate actions for a tutor', async () => {
    const { fixture, element } = render('TUTOR');
    await fixture.whenStable();
    expect(element.querySelector('tp-question-card')).not.toBeNull();
    expect(element.textContent).not.toContain('New question');
    expect(element.textContent).not.toContain('Generate questions');
  });
  it('keeps questions readable after a course is archived', async () => {
    const { fixture, element } = render('TEACHER', 'ARCHIVED');
    await fixture.whenStable();
    expect(element.querySelector('tp-question-card')).not.toBeNull();
    expect(element.querySelector('mat-card-actions')).toBeNull();
    expect(element.textContent).not.toContain('New question');
  });
});
