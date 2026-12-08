import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { QuestionApi } from '@tutor-web/api';
import { of } from 'rxjs';
import { QuestionCard } from './question-card';
import { question } from './question-test-data';

function render(editable: boolean) {
  const review = vi
    .fn()
    .mockReturnValue(of({ ...question, status: 'APPROVED' }));
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: QuestionApi, useValue: { review } },
    ],
  });
  const fixture = TestBed.createComponent(QuestionCard);
  fixture.componentRef.setInput('question', question);
  fixture.componentRef.setInput('editable', editable);
  const changed = vi.fn();
  fixture.componentInstance.changed.subscribe(changed);
  fixture.detectChanges();
  return {
    fixture,
    review,
    changed,
    element: fixture.nativeElement as HTMLElement,
  };
}

describe('QuestionCard', () => {
  it('only responds to shortcuts on the card itself and emits the updated question', () => {
    const { fixture, element, review, changed } = render(true);
    const press = (target: Element | null, key: string) =>
      target?.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true }),
      );
    const card = element.querySelector('mat-card');
    press(card, 'r');
    fixture.detectChanges();
    expect(element.querySelector('textarea')).not.toBeNull();
    press(element.querySelector('textarea'), 'a');
    expect(review).not.toHaveBeenCalled();
    press(card, 'a');
    expect(review).toHaveBeenCalledExactlyOnceWith(
      question.id,
      'approve',
      undefined,
    );
    expect(changed).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'APPROVED' }),
    );
  });

  it('submits a rejection reason without navigating away from the card', () => {
    const { fixture, element, review } = render(true);
    element
      .querySelector('mat-card')
      ?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'r', bubbles: true }),
      );
    fixture.detectChanges();
    const reason = element.querySelector('textarea');
    if (!reason) throw new Error('Expected a rejection reason input');
    reason.value = 'Explain the difference between the first two options.';
    reason.dispatchEvent(new Event('input'));
    const submit = new Event('submit', { cancelable: true });
    element.querySelector('form')?.dispatchEvent(submit);
    expect(submit.defaultPrevented).toBe(true);
    expect(review).toHaveBeenCalledExactlyOnceWith(
      question.id,
      'reject',
      'Explain the difference between the first two options.',
    );
  });

  it('shows the provenance without review actions for a tutor', () => {
    const { element } = render(false);
    expect(element.querySelector('a')?.getAttribute('href')).toBe(
      '/lessons/lesson-1',
    );
    expect(element.textContent).toContain('AI generated');
    expect(element.querySelector('mat-card-actions')).toBeNull();
  });

  it('labels the options, flags the correct one and totals the rubric marks', () => {
    const { fixture, element } = render(true);
    expect(element.querySelector('.options li.correct')?.textContent).toContain(
      'Correct',
    );
    fixture.componentRef.setInput('question', {
      ...question,
      type: 'WRITING',
      options: null,
      correctOption: null,
      referenceAnswer: 'Roots take in water.',
      rubric: [
        { criterion: 'Names the part', maxPoints: 2 },
        { criterion: 'Explains uptake', maxPoints: 3 },
      ],
    });
    fixture.detectChanges();
    expect(element.textContent).toContain('Writing · 5 marks');
    expect(element.querySelector('.reference')?.textContent).toContain(
      'Roots take in water.',
    );
    expect(element.querySelectorAll('tbody tr')).toHaveLength(2);
  });
});
