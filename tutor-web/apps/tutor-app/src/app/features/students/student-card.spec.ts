import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { StudentCard } from './student-card';

describe('StudentCard', () => {
  it('links to the student and shows mastery and last activity', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const view = TestBed.createComponent(StudentCard);
    view.componentRef.setInput('student', {
      id: 'student',
      displayName: 'Sam Student',
      averageMastery: 0.63,
      lastActiveAt: '2026-11-30T11:15:00Z',
    });
    view.detectChanges();
    const element = view.nativeElement as HTMLElement;
    expect(element.querySelector('a')?.getAttribute('href')).toBe(
      '/students/student',
    );
    expect(element.textContent).toContain('63%');
    expect(element.textContent).toContain('Nov 30, 2026');
    view.componentRef.setInput('student', {
      id: 'student',
      displayName: 'Sam Student',
      averageMastery: null,
      lastActiveAt: null,
    });
    view.detectChanges();
    expect(element.textContent).toContain('No practice activity yet');
    expect(element.textContent).toContain('No grades yet');
  });
});
