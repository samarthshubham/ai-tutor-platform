import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { ContentApi, CourseApi, LessonApi, Role } from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import { of, Subject, throwError } from 'rxjs';
import { CourseDetail } from './course-detail';

const topic = { id: 't', name: 'Plants', position: 1 };
const course = {
  id: 'c',
  title: 'Science',
  subject: 'Science',
  gradeLevel: 8,
  teacherName: 'Tara',
  status: 'ACTIVE',
  description: null,
  topics: [topic],
};
const student = { id: 's', displayName: 'Sam', role: 'STUDENT' };
function render(role: Role) {
  const api = {
    get: vi.fn().mockReturnValue(of(course)),
    students: vi.fn().mockReturnValue(of([])),
    searchStudents: vi.fn().mockReturnValue(of([student])),
    enroll: vi.fn().mockReturnValue(of({})),
    remove: vi.fn().mockReturnValue(of(null)),
    addTopic: vi.fn().mockReturnValue(of(topic)),
    updateTopic: vi.fn().mockReturnValue(of(topic)),
    deleteTopic: vi
      .fn()
      .mockReturnValue(
        throwError(() => ({ status: 409, message: 'Topic is in use' })),
      ),
  };
  const lesson = {
    list: vi
      .fn()
      .mockReturnValue(
        of({ content: [], page: 0, totalPages: 0, totalElements: 0 }),
      ),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: { paramMap: of(convertToParamMap({ courseId: 'c' })) },
      },
      { provide: AuthService, useValue: { role: signal(role) } },
      { provide: CourseApi, useValue: api },
      { provide: LessonApi, useValue: lesson },
      {
        provide: ContentApi,
        useValue: {
          search: vi.fn(),
          indexStatus: vi
            .fn()
            .mockReturnValue(of({ status: 'NOT_INDEXED', chunkCount: 0 })),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(CourseDetail);
  return {
    fixture,
    component: fixture.componentInstance,
    api,
    lesson,
    element: fixture.nativeElement as HTMLElement,
  };
}

describe('CourseDetail', () => {
  it('groups staff lessons under their topics with status chips and a summary', async () => {
    const { fixture, api, lesson, element } = render('TEACHER');
    api.get.mockReturnValue(
      of({
        ...course,
        topics: [
          { id: 'b', name: 'Roots', position: 2 },
          { id: 'a', name: 'Leaves', position: 1 },
        ],
      }),
    );
    lesson.list.mockReturnValue(
      of({
        content: [
          {
            id: 'l1',
            title: 'Xylem transport in stems',
            topicId: 'b',
            status: 'DRAFT',
            reviewComment: 'Add an example.',
            publishedVersion: null,
            updatedAt: '2026-11-03T10:00:00Z',
          },
          {
            id: 'l2',
            title: 'Stomata and gas exchange',
            topicId: 'a',
            status: 'PUBLISHED',
            reviewComment: null,
            publishedVersion: 1,
            updatedAt: '2026-11-10T10:00:00Z',
          },
        ],
        page: 0,
        totalPages: 1,
        totalElements: 2,
      }),
    );
    await fixture.whenStable();
    const headings = Array.from(
      element.querySelectorAll('.group-title'),
      (heading) => heading.textContent?.trim(),
    ).slice(0, 2);
    expect(headings).toEqual(['1. Leaves', '2. Roots']);
    expect(element.textContent).toContain('2 lessons · 2 topics');
    expect(element.querySelector('a[href="/lessons/l1"]')?.textContent).toBe(
      'Xylem transport in stems',
    );
    expect(element.querySelector('a[href="/lessons/l2"]')?.textContent).toBe(
      'Stomata and gas exchange',
    );
    expect(element.textContent).toContain('Changes requested');
    expect(element.textContent).toContain('Published');
    expect(element.querySelectorAll('tp-lesson-index-chip')).toHaveLength(2);
    expect(element.querySelector('.initials')?.textContent).toBe('SC');
  });

  it('shows lessons and hides enrollment and authoring from students', async () => {
    const { fixture, api, lesson, element } = render('STUDENT');
    lesson.list.mockReturnValue(
      of({
        content: [{ id: 'l', title: 'Photosynthesis' }],
        page: 0,
        totalPages: 1,
        totalElements: 1,
      }),
    );
    await fixture.whenStable();
    expect(
      element.querySelector('a[href="/lessons/l"]')?.textContent,
    ).toContain('Photosynthesis');
    expect(api.students).not.toHaveBeenCalled();
    expect(element.textContent).not.toContain('New lesson');
    expect(element.querySelector('tp-course-content-search')).toBeNull();
  });

  it('loads, empties, and reports course errors', async () => {
    const { fixture, api, component, element } = render('TEACHER');
    const pending = new Subject();
    api.get.mockReturnValueOnce(pending);
    fixture.detectChanges();
    expect(element.querySelector('tp-loading')).not.toBeNull();
    pending.error({
      status: 503,
      code: 'UNAVAILABLE',
      message: 'Course unavailable',
    });
    await fixture.whenStable();
    expect(element.querySelector('tp-error-banner')?.textContent).toContain(
      'Course unavailable',
    );
    component.course.reload();
    await fixture.whenStable();
    expect(element.textContent).toContain('No lessons');
  });

  it('edits topics and shows the server conflict for an in-use topic', async () => {
    const { fixture, component, api } = render('TEACHER');
    await fixture.whenStable();
    component.addTopic();
    component.topicName.setValue(' Roots ');
    component.addTopic();
    expect(api.addTopic).toHaveBeenCalledExactlyOnceWith('c', 'Roots');
    component.saveTopic();
    component.editTopic(topic);
    component.topicForm.setValue({ name: 'Leaves', position: 2 });
    component.saveTopic();
    expect(api.updateTopic).toHaveBeenCalledWith({
      id: 't',
      name: 'Leaves',
      position: 2,
    });
    component.deleteTopic('t');
    expect(component.topicsMutation.error()?.message).toBe('Topic is in use');
    component.topicsMutation.retry();
    expect(api.deleteTopic).toHaveBeenCalledTimes(2);
  });

  it('searches, enrolls and removes a student with refreshes after writes', async () => {
    const { fixture, component, api } = render('TEACHER');
    await fixture.whenStable();
    expect(component.enrolled('s')).toBe(false);
    component.findStudents();
    component.studentQuery.setValue(' Sam ');
    component.findStudents();
    await fixture.whenStable();
    component.findStudents();
    expect(api.searchStudents).toHaveBeenCalledWith('c', 'Sam');
    api.students.mockReturnValueOnce(of([student]));
    component.enroll('s');
    await fixture.whenStable();
    expect(component.enrolled('s')).toBe(true);
    component.remove('s');
    await fixture.whenStable();
    expect(component.enrolled('s')).toBe(false);
    expect(api.enroll).toHaveBeenCalledWith('c', 's');
    expect(api.remove).toHaveBeenCalledWith('c', 's');
  });
});
