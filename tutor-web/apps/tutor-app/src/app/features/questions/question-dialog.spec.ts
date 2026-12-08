import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { LessonApi, QuestionApi } from '@tutor-web/api';
import { throwError } from 'rxjs';
import { QuestionDialog } from './question-dialog';
import { question } from './question-test-data';

function render(item = question) {
  const edit = vi.fn().mockReturnValue(
    throwError(() => ({
      code: 'VALIDATION',
      status: 400,
      message: 'Invalid question',
      fields: { stem: 'Make the question stem more specific.' },
    })),
  );
  TestBed.configureTestingModule({
    providers: [
      { provide: MAT_DIALOG_DATA, useValue: { question: item } },
      { provide: MatDialogRef, useValue: { close: vi.fn() } },
      { provide: QuestionApi, useValue: { edit } },
      { provide: LessonApi, useValue: {} },
    ],
  });
  const fixture = TestBed.createComponent(QuestionDialog);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  const submit = () =>
    element.querySelector('form')?.dispatchEvent(new Event('submit'));
  const fill = (selector: string, value: string) => {
    const control = element.querySelector<HTMLInputElement>(selector);
    if (!control) throw new Error('Expected question editor input');
    control.value = value;
    control.dispatchEvent(new Event('input'));
  };
  return { fixture, edit, element, submit, fill };
}

describe('QuestionDialog', () => {
  it('blocks duplicate options and shows the returned error beside the stem', () => {
    const { fixture, edit, element, submit, fill } = render();
    fill(
      'fieldset[formArrayName="options"] .option-row:nth-of-type(2) mat-form-field input',
      ' Root ',
    );
    submit();
    fixture.detectChanges();
    expect(edit).not.toHaveBeenCalled();
    expect(
      element.querySelector('#question-options-error')?.textContent,
    ).toContain('Enter four distinct');
    fill(
      'fieldset[formArrayName="options"] .option-row:nth-of-type(2) mat-form-field input',
      'Stem',
    );
    submit();
    fixture.detectChanges();
    expect(edit).toHaveBeenCalledOnce();
    expect(
      element.querySelector('#question-stem-error')?.textContent,
    ).toContain('Make the question stem more specific.');
  });

  it('requires whole-number rubric points between one and ten', () => {
    const { fixture, edit, element, submit, fill } = render({
      ...question,
      type: 'WRITING',
      referenceAnswer: 'The root absorbs water.',
      options: null,
      correctOption: null,
      rubric: [{ criterion: 'Names a root', maxPoints: 3 }],
    });
    for (const invalid of ['0', '3.5', '11']) {
      fill('input[formControlName="maxPoints"]', invalid);
      submit();
    }
    fixture.detectChanges();
    expect(edit).not.toHaveBeenCalled();
    expect(
      element.querySelector('#question-rubric-error')?.textContent,
    ).toContain('whole number from 1 to 10');
    fill('input[formControlName="maxPoints"]', '10');
    submit();
    expect(edit).toHaveBeenCalledWith(
      question.id,
      expect.objectContaining({
        rubric: [{ criterion: 'Names a root', maxPoints: 10 }],
      }),
    );
  });

  it('shows the total marks and updates it as criteria change', () => {
    const { fixture, element, fill } = render({
      ...question,
      type: 'WRITING',
      referenceAnswer: 'The root absorbs water.',
      options: null,
      correctOption: null,
      rubric: [
        { criterion: 'Names a root', maxPoints: 3 },
        { criterion: 'Explains uptake', maxPoints: 2 },
      ],
    });
    expect(element.querySelector('.footer-note')?.textContent).toContain(
      'Total 5 marks',
    );
    fill('.rubric-row input[type="number"]', '4');
    fixture.detectChanges();
    expect(element.querySelector('.footer-note')?.textContent).toContain(
      'Total 6 marks',
    );
    expect(element.querySelector('tp-status-chip')?.textContent).toContain(
      'AI generated',
    );
  });

  it('marks the correct answer with a radio button on its option', () => {
    const { fixture, element } = render();
    const radios = element.querySelectorAll<HTMLInputElement>(
      'fieldset.options input[type="radio"]',
    );
    expect(radios).toHaveLength(4);
    expect(radios[0].checked).toBe(true);
    radios[2].click();
    fixture.detectChanges();
    expect(
      element.querySelector('.option-row.correct input[type="radio"]'),
    ).toBe(radios[2]);
  });
});
