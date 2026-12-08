import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ClassTables } from './class-tables';
import { MasteryBars } from './mastery-bars';
import { classProgress, mastery, summary } from './progress-test-data';
import { ScoreTrend } from './score-trend';

describe('MasteryBars', () => {
  it('shows the mastery band, value, and a labelled meter without relying on color', () => {
    const view = TestBed.createComponent(MasteryBars);
    view.componentRef.setInput('topics', mastery);
    view.detectChanges();
    const element = view.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Beginning · 37%');
    expect(
      element.querySelector<HTMLMeterElement>(
        'meter[aria-label="Photosynthesis mastery"]',
      )?.value,
    ).toBe(0.37);
  });
});

describe('ScoreTrend', () => {
  it('orders dates, plots the scores and provides a labelled table', () => {
    const view = TestBed.createComponent(ScoreTrend);
    view.componentRef.setInput('scores', summary.scoreByDay);
    view.detectChanges();
    const element = view.nativeElement as HTMLElement;
    expect(
      element.querySelector('[role="img"]')?.getAttribute('aria-label'),
    ).toContain('Average score');
    expect(element.querySelector('polyline')?.getAttribute('points')).toBe(
      '40,90 340,60',
    );
    expect(element.querySelector('caption')?.textContent?.trim()).toBe(
      'Average score by UTC date',
    );
    expect(element.querySelector('tbody')?.textContent).toMatch(
      /Nov 28.*30%.*Nov 30.*60%/s,
    );
  });

  it('renders a marker with one date', () => {
    const view = TestBed.createComponent(ScoreTrend);
    view.componentRef.setInput('scores', summary.scoreByDay.slice(0, 1));
    view.detectChanges();
    const element = view.nativeElement as HTMLElement;
    expect(element.querySelectorAll('circle')).toHaveLength(1);
  });
});

describe('ClassTables', () => {
  it('presents a sortable class table with links for teachers', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const view = TestBed.createComponent(ClassTables);
    view.componentRef.setInput('progress', classProgress);
    view.componentRef.setInput('linkStudents', true);
    view.detectChanges();
    const element = view.nativeElement as HTMLElement;
    const keys = Array.from(
      element.querySelectorAll<HTMLButtonElement>('th button'),
    );
    const names = () =>
      Array.from(element.querySelectorAll('th a'), (link) =>
        link.textContent?.trim(),
      );
    expect(names()).toEqual(['Sam Student', 'Sara Student']);
    expect(element.querySelector('th a')?.getAttribute('href')).toBe(
      '/students/student?courseId=course',
    );
    keys[0].click();
    view.detectChanges();
    expect(names()).toEqual(['Sara Student', 'Sam Student']);
    keys[1].click();
    keys[2].click();
    keys[3].click();
    view.detectChanges();
    expect(
      element.querySelector('th[aria-sort="descending"]')?.textContent,
    ).toContain('Last active');
    expect(names()).toEqual(['Sam Student', 'Sara Student']);
    view.componentRef.setInput('linkStudents', false);
    view.detectChanges();
    expect(names()).toEqual([]);
  });

  it('summarises the class and lists the lowest-mastery students first', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const view = TestBed.createComponent(ClassTables);
    view.componentRef.setInput('progress', {
      ...classProgress,
      studentSummaries: [
        ...classProgress.studentSummaries,
        {
          studentId: 'secure',
          displayName: 'Sia Student',
          averageMastery: 0.85,
          attemptsGraded: 5,
          lastActiveAt: null,
        },
      ],
    });
    view.componentRef.setInput('linkStudents', true);
    view.detectChanges();
    const element = view.nativeElement as HTMLElement;
    const tiles = Array.from(element.querySelectorAll('.tile dd'), (tile) =>
      tile.textContent?.trim(),
    );
    expect(tiles).toEqual(['2', '61%', '1']);
    const attention = Array.from(
      element.querySelectorAll('.attention li a'),
      (link) => link.textContent?.trim(),
    );
    expect(attention).toEqual(['Sam Student', 'Sia Student']);
    expect(element.querySelector('.attention')?.textContent).not.toContain(
      'Sara Student',
    );
  });

  it('describes an empty class', () => {
    const view = TestBed.createComponent(ClassTables);
    view.componentRef.setInput('progress', {
      ...classProgress,
      students: 0,
      topics: [],
      studentSummaries: [],
    });
    view.detectChanges();
    expect((view.nativeElement as HTMLElement).textContent).toContain(
      'No enrolled students',
    );
  });
});
