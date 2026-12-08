import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import {
  CourseApi,
  LessonApi,
  PracticeApi,
  ProgressApi,
  Role,
  UserApi,
} from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import { NEVER, of, throwError } from 'rxjs';
import { MatDialog } from '@angular/material/dialog';
import { CourseList } from './course-list';

const course = {
  id: 'c',
  title: 'Plants',
  subject: 'Science',
  teacherName: 'Tara',
  gradeLevel: 8,
  description: 'Plants and growth',
  status: 'ACTIVE',
  topics: [],
};
function render(role: Role) {
  const api = {
    list: vi.fn().mockReturnValue(of({ content: [], page: 0, totalPages: 0 })),
    create: vi.fn().mockReturnValue(of(course)),
  };
  const practice = {
    list: vi.fn().mockReturnValue(of({ content: [], page: 0, totalPages: 1 })),
  };
  const progress = { mastery: vi.fn().mockReturnValue(of([])) };
  const lessons = {
    list: vi.fn().mockReturnValue(of({ content: [], totalElements: 0 })),
  };
  const users = {
    list: vi.fn().mockReturnValue(
      of({
        content: [{ id: 't', displayName: 'Tara', username: 'teacher1' }],
      }),
    ),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: AuthService,
        useValue: { role: signal(role), user: signal({ id: 'student' }) },
      },
      { provide: PracticeApi, useValue: practice },
      { provide: ProgressApi, useValue: progress },
      { provide: LessonApi, useValue: lessons },
      { provide: CourseApi, useValue: api },
      { provide: UserApi, useValue: users },
    ],
  });
  const navigate = vi
    .spyOn(TestBed.inject(Router), 'navigate')
    .mockResolvedValue(true);
  const fixture = TestBed.createComponent(CourseList);
  return {
    fixture,
    component: fixture.componentInstance,
    api,
    users,
    practice,
    progress,
    lessons,
    navigate,
    element: fixture.nativeElement as HTMLElement,
  };
}

describe('CourseList', () => {
  it('loads a paged student list with no create control', async () => {
    const { fixture, element, api, component } = render('STUDENT');
    api.list
      .mockReturnValueOnce(NEVER)
      .mockReturnValueOnce(of({ content: [course], page: 1, totalPages: 2 }));
    fixture.detectChanges();
    expect(element.querySelector('tp-loading')).not.toBeNull();
    component.page.set(1);
    await fixture.whenStable();
    expect(element.querySelector('a')?.textContent).toBe('Plants');
    expect(element.textContent).not.toContain('New course');
  });

  it('creates a course as its teacher and shows an empty state beforehand', async () => {
    const { fixture, element, component, api, navigate } = render('TEACHER');
    await fixture.whenStable();
    expect(element.textContent).toContain('No courses');
    component.creating.set(true);
    component.create();
    expect(api.create).not.toHaveBeenCalled();
    component.form.patchValue({
      title: 'Plants',
      subject: 'Science',
      gradeLevel: 8,
    });
    component.create();
    expect(api.create).toHaveBeenCalledWith({
      title: 'Plants',
      subject: 'Science',
      gradeLevel: 8,
      description: null,
      teacherId: null,
    });
    expect(navigate).toHaveBeenCalledWith(['/courses', 'c']);
  });

  it('requires an admin to select a teacher and allows retrying a failed list', async () => {
    const { fixture, element, component, api, users } = render('ADMIN');
    api.list.mockReturnValueOnce(
      throwError(() => ({
        status: 503,
        code: 'UNAVAILABLE',
        message: 'Offline',
      })),
    );
    await fixture.whenStable();
    expect(element.querySelector('tp-error-banner')?.textContent).toContain(
      'Offline',
    );
    element.querySelector<HTMLButtonElement>('tp-error-banner button')?.click();
    component.creating.set(true);
    component.form.patchValue({
      title: 'Plants',
      subject: 'Science',
      description: 'Living things',
    });
    component.create();
    expect(api.create).not.toHaveBeenCalled();
    component.teacherQuery.setValue('Tara');
    component.findTeachers();
    await fixture.whenStable();
    expect(users.list).toHaveBeenCalledWith({ role: 'TEACHER', q: 'Tara' });
    expect(element.querySelector('option[value="t"]')?.textContent).toContain(
      'Tara',
    );
    component.findTeachers();
    component.form.controls.teacherId.setValue('t');
    component.create();
    expect(api.create).toHaveBeenCalledWith(
      expect.objectContaining({ teacherId: 't', description: 'Living things' }),
    );
  });

  it('shows initials, mastery, the next lesson and a continue card for a student', async () => {
    const { fixture, element, api, practice, progress, lessons } =
      render('STUDENT');
    api.list.mockReturnValue(
      of({
        content: [{ ...course, title: 'Algebra I', topics: [{}, {}] }],
        page: 0,
        totalPages: 1,
        totalElements: 1,
      }),
    );
    practice.list.mockReturnValue(
      of({
        content: [
          {
            id: 'older',
            title: 'Old set',
            status: 'IN_PROGRESS',
            createdAt: '2026-12-01T10:00:00Z',
            courseId: 'c',
            items: [],
          },
          {
            id: 'latest',
            title: 'Linear equations',
            status: 'IN_PROGRESS',
            createdAt: '2026-12-02T10:00:00Z',
            courseId: 'c',
            items: [
              { attempt: { status: 'GRADING' } },
              { attempt: { status: 'DRAFT' } },
            ],
          },
          { id: 'done', status: 'GRADED', createdAt: '2026-12-03T10:00:00Z' },
        ],
      }),
    );
    progress.mastery.mockReturnValue(
      of([
        { topicId: 'a', mastery: 0.8 },
        { topicId: 'b', mastery: 0.4 },
      ]),
    );
    lessons.list.mockReturnValue(
      of({
        totalElements: 2,
        content: [
          { id: 'l1', title: 'Intro', topicId: 'a' },
          { id: 'l2', title: 'Weak topic lesson', topicId: 'b' },
        ],
      }),
    );
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const text = element.textContent?.replace(/\s+/g, ' ');
    expect(text).toContain('Continue');
    expect(text).toContain('Linear equations');
    expect(text).toContain('1 of 2 answered');
    expect(text).not.toContain('Old set');
    expect(element.querySelector('.initials')?.textContent).toBe('AI');
    expect(text).toContain('60%');
    expect(text).toContain('Next: Weak topic lesson');
    expect(text).toContain('2 lessons · 2 topics');
  });

  it('opens the start practice dialog from the student header', async () => {
    const { fixture, element } = render('STUDENT');
    const open = vi
      .spyOn(TestBed.inject(MatDialog), 'open')
      .mockReturnValue({ afterClosed: () => of(undefined) } as never);
    await fixture.whenStable();
    fixture.detectChanges();
    Array.from(element.querySelectorAll('button'))
      .find((candidate) => candidate.textContent?.trim() === 'Start practice')
      ?.click();
    expect(open).toHaveBeenCalled();
  });
});
