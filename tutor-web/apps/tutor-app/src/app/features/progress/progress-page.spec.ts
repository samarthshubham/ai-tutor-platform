import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  provideRouter,
  Router,
} from '@angular/router';
import { CourseApi, PracticeApi, ProgressApi } from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import { of, Subject, throwError } from 'rxjs';
import { practice } from '../practice/practice-test-data';
import { ClassProgressPage } from './class-progress-page';
import {
  classProgress,
  course,
  mastery,
  sam,
  summary,
} from './progress-test-data';
import { ProgressPage } from './progress-page';

const coursePage = { page: 0, totalPages: 1, content: [course] };
const error = {
  status: 500,
  code: 'INTERNAL_ERROR',
  message: 'Progress could not be loaded.',
};

async function ownProgress() {
  const student = vi.fn().mockReturnValue(of(summary));
  const list = vi.fn().mockReturnValue(of(coursePage));
  const start = vi.fn().mockReturnValue(of(practice()));
  const pending = new Subject<typeof coursePage>();
  list.mockReturnValueOnce(pending);
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: CourseApi, useValue: { list } },
      { provide: AuthService, useValue: { user: signal(sam) } },
      {
        provide: ProgressApi,
        useValue: { student, mastery: () => of(mastery) },
      },
      {
        provide: PracticeApi,
        useValue: {
          start,
          list: () => of({ ...coursePage, content: [practice()] }),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(ProgressPage);
  fixture.detectChanges();
  expect(fixture.nativeElement.querySelector('tp-loading')).not.toBeNull();
  return {
    fixture,
    student,
    list,
    start,
    pending,
    element: fixture.nativeElement as HTMLElement,
  };
}

describe('ProgressPage', () => {
  it('loads mastery and attempts, then starts SELF practice from a weak topic', async () => {
    const { fixture, element, start, pending } = await ownProgress();
    const navigate = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);
    pending.next(coursePage);
    pending.complete();
    await fixture.whenStable();
    expect(element.textContent).toContain('Completed sessions');
    expect(
      element
        .querySelector('section[aria-label="Recent attempts"] a')
        ?.getAttribute('href'),
    ).toBe('/practice/session/results');
    const action = element.querySelector<HTMLButtonElement>(
      'button[aria-label="Practise this: Photosynthesis"]',
    );
    expect(action).not.toBeNull();
    action?.click();
    expect(start).toHaveBeenCalledExactlyOnceWith({
      courseId: course.id,
      topicId: 'topic',
      mode: 'SELF',
      questionCount: 5,
    });
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/practice', 'session']);
  });

  it('retries progress load and invites a student with no grades to practise', async () => {
    const { fixture, element, student, pending } = await ownProgress();
    student.mockReturnValueOnce(throwError(() => error)).mockReturnValue(
      of({
        ...summary,
        attemptsGraded: 0,
        scoreByDay: [],
        recentAttempts: [],
        weakTopics: [],
      }),
    );
    pending.next(coursePage);
    pending.complete();
    await fixture.whenStable();
    expect(element.textContent).toContain(error.message);
    element.querySelector<HTMLButtonElement>('tp-error-banner button')?.click();
    await fixture.whenStable();
    expect(element.textContent).toContain('No graded practice yet');
    const navigate = vi
      .spyOn(TestBed.inject(Router), 'navigate')
      .mockResolvedValue(true);
    element.querySelector<HTMLButtonElement>('tp-empty-state button')?.click();
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/practice']);
  });

  it('shows an empty state when the student has no courses', async () => {
    const { fixture, element, pending, student } = await ownProgress();
    pending.next({ ...coursePage, content: [] });
    pending.complete();
    await fixture.whenStable();
    expect(element.textContent).toContain('No enrolled courses');
    expect(student).not.toHaveBeenCalled();
  });
});

describe('ClassProgressPage', () => {
  it.each([undefined, course.id])(
    'loads class progress with route course %s',
    async (id) => {
      const read = vi.fn().mockReturnValue(of(classProgress));
      TestBed.configureTestingModule({
        providers: [
          provideRouter([]),
          { provide: AuthService, useValue: { role: signal('TEACHER') } },
          {
            provide: ActivatedRoute,
            useValue: { paramMap: of(convertToParamMap({ courseId: id })) },
          },
          {
            provide: CourseApi,
            useValue: { list: () => of(coursePage), get: () => of(course) },
          },
          { provide: ProgressApi, useValue: { course: read } },
        ],
      });
      const fixture = TestBed.createComponent(ClassProgressPage);
      await fixture.whenStable();
      const element = fixture.nativeElement as HTMLElement;
      expect(read).toHaveBeenCalledExactlyOnceWith(course.id);
      expect(element.textContent).toContain('Class progress');
      expect(element.textContent).toContain('Mastery by topic');
      expect(
        element.querySelector('a[href="/students/student?courseId=course"]'),
      ).not.toBeNull();
    },
  );
});
