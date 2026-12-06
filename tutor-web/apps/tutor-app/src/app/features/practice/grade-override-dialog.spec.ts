import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { PracticeApi, PracticeAttempt } from '@tutor-web/api';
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

  describe('when the effective grade is a human override without history', () => {
    const attempt: PracticeAttempt = {
      ...draft,
      status: 'GRADED',
      grade: {
        ...grade,
        id: 'override-grade',
        source: 'HUMAN',
        score: 84,
        gradedAt: '2026-11-30T11:00:00Z',
      },
    };
    const historyRequest = {
      method: 'GET',
      url: `/api/attempts/${attempt.id}`,
    };

    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: MAT_DIALOG_DATA, useValue: attempt },
          { provide: MatDialogRef, useValue: { close: vi.fn() } },
        ],
      });
    });

    afterEach(() => TestBed.inject(HttpTestingController).verify());

    it('shows loading and then the newest non-human score', async () => {
      const fixture = TestBed.createComponent(GradeOverrideDialog);
      const element = fixture.nativeElement as HTMLElement;
      fixture.detectChanges();
      const request = TestBed.inject(HttpTestingController).expectOne(
        historyRequest,
      );
      expect(element.querySelector('tp-loading')?.textContent).toContain(
        'Loading original grade',
      );
      expect(element.querySelector('.description')).toBeNull();

      request.flush({
        ...attempt,
        grades: [
          grade,
          attempt.grade,
          {
            ...grade,
            id: 'automatic-grade',
            source: 'AUTO',
            score: 60,
            gradedAt: '2026-11-30T09:30:00Z',
          },
        ],
      });
      await fixture.whenStable();
      fixture.detectChanges();

      expect(element.querySelector('tp-loading')).toBeNull();
      expect(element.querySelector('.description')?.textContent).toContain(
        'Model score 75',
      );
    });

    it('shows an error and fetches grade history again on retry', async () => {
      const fixture = TestBed.createComponent(GradeOverrideDialog);
      const element = fixture.nativeElement as HTMLElement;
      const http = TestBed.inject(HttpTestingController);
      fixture.detectChanges();
      http
        .expectOne(historyRequest)
        .flush(null, { status: 503, statusText: 'Service Unavailable' });
      await fixture.whenStable();
      fixture.detectChanges();

      const retry = element.querySelector<HTMLButtonElement>(
        'tp-error-banner button',
      );
      expect(retry?.textContent?.trim()).toBe('Retry');
      retry?.click();
      fixture.detectChanges();
      expect(element.querySelector('tp-loading')).not.toBeNull();

      http.expectOne(historyRequest).flush({ ...attempt, grades: [grade] });
      await fixture.whenStable();
      fixture.detectChanges();

      expect(element.querySelector('tp-error-banner')).toBeNull();
      expect(element.querySelector('.description')?.textContent).toContain(
        'Model score 75',
      );
    });
  });
});
