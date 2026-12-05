import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import {
  CourseApi,
  PracticeApi,
  ProgressApi,
  Role,
  UserApi,
} from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import { of, throwError } from 'rxjs';
import { practice } from '../practice/practice-test-data';
import {
  course,
  mastery,
  sam,
  sara,
  summary,
} from '../progress/progress-test-data';
import { StudentList } from './student-list';
import { StudentPage } from './student-page';

const otherCourse = { ...course, id: 'other', title: 'Other course' };
const expiredCourse = { ...course, id: 'archive', status: 'ARCHIVED' };
const noAccess = {
  status: 404,
  code: 'NOT_FOUND',
  message: 'Course not found',
};
const assigned = {
  ...practice(),
  mode: 'ASSIGNED',
  title: 'A follow-up assignment',
  dueAt: '2030-11-30T11:15:00Z',
};

function provide(role: Role, linked = [sam], studentId = sam.id) {
  const list = vi.fn().mockReturnValue(
    of({
      content: [practice(), assigned],
      page: 0,
      totalPages: 1,
    }),
  );
  const open = vi.fn().mockReturnValue({ afterClosed: () => of(assigned) });
  const roster = vi.fn().mockReturnValue(of(linked));
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuthService, useValue: { role: signal(role) } },
      { provide: UserApi, useValue: { myStudents: () => of(linked) } },
      {
        provide: ActivatedRoute,
        useValue: {
          paramMap: of(convertToParamMap({ studentId })),
          queryParamMap: of(convertToParamMap({ courseId: course.id })),
        },
      },
      {
        provide: CourseApi,
        useValue: {
          list: () =>
            of({
              content: [course, otherCourse, expiredCourse],
              page: 0,
              totalPages: 1,
            }),
          students: roster,
        },
      },
      { provide: PracticeApi, useValue: { list } },
      {
        provide: ProgressApi,
        useValue: {
          mastery: (id: string, courseId: string) => {
            if (courseId === otherCourse.id || id !== sam.id)
              return throwError(() => noAccess);
            return of(courseId === course.id ? mastery : []);
          },
          student: () => of(summary),
        },
      },
      { provide: MatDialog, useValue: { open } },
    ],
  });
  return { list, open, roster };
}

describe('StudentList', () => {
  it('shows linked students, their average mastery and their activity', async () => {
    provide('TUTOR', [sam, sara]);
    const fixture = TestBed.createComponent(StudentList);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('h1')?.textContent).toBe('My students');
    const cards = element.querySelectorAll('tp-student-card');
    expect(cards).toHaveLength(2);
    expect(cards[0].textContent).toContain('Sam Student');
    expect(cards[0].textContent).toContain('37%');
    expect(cards[0].textContent).toContain('Needs help');
    expect(cards[0].textContent).toContain(mastery[0].topicName);
    expect(cards[1].textContent).toContain('No grades yet');
  });

  it('shows an empty parent list when there are no links', async () => {
    provide('PARENT', []);
    const fixture = TestBed.createComponent(StudentList);
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('My children');
    expect(fixture.nativeElement.textContent).toContain('No students yet');
  });
});

describe('StudentPage', () => {
  it('shows progress and assigned sessions to a linked parent without an assignment action', async () => {
    const { open } = provide('PARENT');
    const fixture = TestBed.createComponent(StudentPage);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('h1')?.textContent).toBe(sam.displayName);
    expect(
      element.querySelector('[role="tab"][aria-selected="true"]')?.textContent,
    ).toContain(course.title);
    expect(
      element.querySelector('section[aria-label="Topic mastery"]')?.textContent,
    ).toContain(mastery[0].topicName);
    const table = element.querySelector(
      'table[aria-label="Practice sessions"]',
    );
    expect(table?.textContent).toContain('A follow-up assignment');
    expect(
      table?.querySelector('a[aria-label="View A follow-up assignment"]'),
    ).not.toBeNull();
    expect(element.textContent).toContain('Assigned');
    expect(element.textContent).not.toContain('Assign practice');
    fixture.componentInstance['assign']();
    expect(open).not.toHaveBeenCalled();
  });

  it.each(['TUTOR', 'TEACHER'] as const)(
    'lets a %s assign practice only in active enrolled courses',
    async (role) => {
      const { open, list, roster } = provide(role);
      const fixture = TestBed.createComponent(StudentPage);
      await fixture.whenStable();
      const button = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
      ).find((button) => button.textContent.trim() === 'Assign practice');
      expect(button).toBeDefined();
      button?.click();
      await fixture.whenStable();
      expect(open).toHaveBeenCalledWith(
        expect.any(Function),
        expect.objectContaining({
          data: {
            studentId: sam.id,
            studentName: sam.displayName,
            courses: [course],
            courseId: course.id,
          },
        }),
      );
      expect(list).toHaveBeenCalledTimes(2);
      if (role === 'TEACHER') expect(roster).toHaveBeenCalledWith(course.id);
    },
  );

  it('does not load sessions for an unlinked student', async () => {
    const { list } = provide('PARENT', [sara]);
    const fixture = TestBed.createComponent(StudentPage);
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Student not found.');
    expect(list).not.toHaveBeenCalled();
  });
});
