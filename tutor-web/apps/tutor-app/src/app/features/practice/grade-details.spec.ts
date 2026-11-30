import { TestBed } from '@angular/core/testing';
import { PracticeGrade } from '@tutor-web/api';
import { GradeDetails } from './grade-details';
import { grade } from './practice-test-data';

describe('GradeDetails', () => {
  const examples: [Partial<PracticeGrade>, string][] = [
    [{ source: 'AI' }, 'AI graded'],
    [{ source: 'HUMAN', graderName: 'Uma Tutor' }, 'Graded by Uma Tutor'],
    [{ source: 'HUMAN', graderName: null }, 'Graded by staff'],
  ];

  it.each(examples)(
    'renders the grader for %j as %s',
    async (details, label) => {
      const fixture = TestBed.createComponent(GradeDetails);
      fixture.componentRef.setInput('grade', { ...grade, ...details });
      await fixture.whenStable();
      const element = fixture.nativeElement as HTMLElement;

      expect(
        element.querySelector('[aria-label="Grade"]')?.textContent,
      ).toContain(label);
    },
  );
});
