import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { PracticeApi } from '@tutor-web/api';
import { of } from 'rxjs';
import { GradeOverrideDialog } from './grade-override-dialog';
import { draft, grade } from './practice-test-data';

describe('GradeOverrideDialog', () => {
  it('requires an in-range score and nonblank feedback before sending the override', () => {
    const replacement = {
      ...grade,
      score: 84,
      feedback: 'Good explanation.',
      source: 'HUMAN',
    };
    const override = vi.fn().mockReturnValue(of(replacement));
    const close = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: MAT_DIALOG_DATA,
          useValue: { ...draft, status: 'GRADED', grade },
        },
        { provide: MatDialogRef, useValue: { close } },
        { provide: PracticeApi, useValue: { override } },
      ],
    });
    const fixture = TestBed.createComponent(GradeOverrideDialog);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.description')?.textContent).toContain(
      'Model score 75',
    );
    const submit = () =>
      element.querySelector('form')?.dispatchEvent(new Event('submit'));
    const edit = (selector: string, value: string) => {
      const field = element.querySelector<HTMLInputElement>(selector);
      if (!field) throw new Error('Expected an override field');
      field.value = value;
      field.dispatchEvent(new Event('input'));
    };
    edit('textarea', '   ');
    submit();
    edit('textarea', replacement.feedback);
    edit('input', '101');
    submit();
    expect(override).not.toHaveBeenCalled();
    edit('input', '84');
    submit();
    expect(override).toHaveBeenCalledExactlyOnceWith(draft.id, {
      score: 84,
      feedback: replacement.feedback,
    });
    expect(close).toHaveBeenCalledExactlyOnceWith(replacement);
  });
});
