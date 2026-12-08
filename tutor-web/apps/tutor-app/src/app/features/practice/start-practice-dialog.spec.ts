import { TestBed } from '@angular/core/testing';
import { MatDialogRef } from '@angular/material/dialog';
import { Course, CourseApi, PracticeApi } from '@tutor-web/api';
import { of, throwError } from 'rxjs';
import { practice } from './practice-test-data';
import { StartPracticeDialog } from './start-practice-dialog';

const course: Course = {
  id: 'course',
  teacherId: 'teacher',
  teacherName: 'Teacher',
  title: 'Science',
  subject: 'Science',
  gradeLevel: 8,
  status: 'ACTIVE',
  description: null,
  topics: [{ id: 'topic', name: 'Photosynthesis', position: 1 }],
};

describe('StartPracticeDialog', () => {
  it('requires a topic and whole question count, handles a conflict, and closes on a valid start', async () => {
    const close = vi.fn();
    const start = vi
      .fn()
      .mockReturnValueOnce(
        throwError(() => ({
          code: 'CONFLICT',
          status: 409,
          message: 'No approved questions',
        })),
      )
      .mockReturnValue(of(practice()));
    TestBed.configureTestingModule({
      providers: [
        {
          provide: CourseApi,
          useValue: {
            list: () => of({ page: 0, totalPages: 1, content: [course] }),
          },
        },
        { provide: PracticeApi, useValue: { start } },
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
    const fixture = TestBed.createComponent(StartPracticeDialog);
    await fixture.whenStable();
    const component = fixture.componentInstance;
    const element = fixture.nativeElement as HTMLElement;
    const form = component['form'];
    const submit = () =>
      element.querySelector('form')?.dispatchEvent(new Event('submit'));
    form.controls.courseId.setValue('course');
    expect(component['topics']()).toEqual(course.topics);
    submit();
    form.controls.topicId.setValue('topic');
    form.controls.questionCount.setValue(2.5);
    submit();
    expect(start).not.toHaveBeenCalled();
    form.controls.questionCount.setValue(4);
    submit();
    fixture.detectChanges();
    expect(element.textContent).toContain('No approved questions');
    submit();
    expect(start).toHaveBeenLastCalledWith({
      courseId: course.id,
      topicId: 'topic',
      questionCount: 4,
      mode: 'SELF',
    });
    expect(close).toHaveBeenCalledExactlyOnceWith(practice());
  });

  it('hides the topic and omits it from the adaptive request', async () => {
    const start = vi.fn(() => of(practice()));
    TestBed.configureTestingModule({
      providers: [
        {
          provide: CourseApi,
          useValue: {
            list: () => of({ page: 0, totalPages: 1, content: [course] }),
          },
        },
        { provide: PracticeApi, useValue: { start } },
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(StartPracticeDialog);
    await fixture.whenStable();
    const component = fixture.componentInstance;
    const element = fixture.nativeElement as HTMLElement;
    const form = component['form'];
    form.controls.courseId.setValue(course.id);
    form.controls.topicId.setValue('topic');
    form.controls.mode.setValue('ADAPTIVE');
    component['setMode']('ADAPTIVE');
    fixture.detectChanges();
    expect(element.querySelector('[formControlName="topicId"]')).toBeNull();
    element.querySelector('form')?.dispatchEvent(new Event('submit'));
    expect(start).toHaveBeenCalledExactlyOnceWith({
      courseId: course.id,
      mode: 'ADAPTIVE',
      questionCount: 5,
    });
    form.controls.mode.setValue('SELF');
    component['setMode']('SELF');
    fixture.detectChanges();
    expect(element.querySelector('[formControlName="topicId"]')).not.toBeNull();
  });

  it('picks the practice type from option cards', async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: CourseApi,
          useValue: {
            list: () => of({ page: 0, totalPages: 1, content: [course] }),
          },
        },
        { provide: PracticeApi, useValue: { start: vi.fn() } },
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(StartPracticeDialog);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const cards = element.querySelectorAll<HTMLLabelElement>('.mode-card');
    expect(cards).toHaveLength(2);
    expect(cards[0].textContent).toContain('Choose a topic');
    expect(cards[1].textContent).toContain('Adaptive');
    expect(element.querySelector('[formControlName="topicId"]')).not.toBeNull();
    cards[1].querySelector('input')?.click();
    fixture.detectChanges();
    expect(fixture.componentInstance['form'].controls.mode.value).toBe(
      'ADAPTIVE',
    );
    expect(element.querySelector('[formControlName="topicId"]')).toBeNull();
    cards[0].querySelector('input')?.click();
    fixture.detectChanges();
    expect(element.querySelector('[formControlName="topicId"]')).not.toBeNull();
  });
});
