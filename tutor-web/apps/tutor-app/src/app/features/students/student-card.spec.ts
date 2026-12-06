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
      courses: ['Science foundations'],
      averageMastery: 0.39,
      weakestTopic: 'Photosynthesis',
      lastActiveAt: '2026-11-30T11:15:00Z',
    });
    view.detectChanges();
    const element = view.nativeElement as HTMLElement;
    expect(element.querySelector('a')?.getAttribute('href')).toBe(
      '/students/student',
    );
    expect(element.textContent).toContain('39%');
    expect(element.textContent).toContain('Science foundations');
    expect(element.textContent).toContain('Photosynthesis');
    expect(element.textContent).toContain('Needs help');
    expect(element.querySelector('meter')?.value).toBe(0.39);
    view.componentRef.setInput('student', {
      ...view.componentInstance.student(),
      averageMastery: 0.4,
    });
    view.detectChanges();
    expect(element.textContent).not.toContain('Needs help');
    expect(element.textContent).toContain('Nov 30, 2026');
    view.componentRef.setInput('student', {
      id: 'student',
      displayName: 'Sam Student',
      courses: [],
      weakestTopic: null,
      averageMastery: null,
      lastActiveAt: null,
    });
    view.detectChanges();
    expect(element.textContent).toContain('No practice activity yet');
    expect(element.textContent).toContain('No grades yet');
  });
});
