import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { PracticeApi, QuestionApi } from '@tutor-web/api';
import { of, throwError } from 'rxjs';
import { practice } from '../practice/practice-test-data';
import { course, sam } from '../progress/progress-test-data';
import { AssignPracticeDialog } from './assign-practice-dialog';

describe('AssignPracticeDialog', () => {
  it('queries approved questions, keeps selected IDs across topic filters, and clears them on a course change', async () => {
    const other = { ...course, id: 'other' };
    const list = vi.fn().mockReturnValue(
      of({
        page: 0,
        totalPages: 1,
        content: [
          {
            id: 'question',
            stem: 'Which gas do plants use?',
            topicId: course.topics[0].id,
            type: 'MCQ',
            difficulty: 2,
          },
        ],
      }),
    );
    const close = vi.fn();
    const assign = vi
      .fn()
      .mockReturnValueOnce(
        throwError(() => ({
          status: 409,
          code: 'CONFLICT',
          message: 'A question is no longer approved.',
        })),
      )
      .mockReturnValue(of(practice()));
    TestBed.configureTestingModule({
      providers: [
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            studentId: sam.id,
            studentName: sam.displayName,
            courses: [course, other],
            courseId: course.id,
          },
        },
        { provide: MatDialogRef, useValue: { close } },
        { provide: QuestionApi, useValue: { list } },
        { provide: PracticeApi, useValue: { assign } },
      ],
    });
    const view = TestBed.createComponent(AssignPracticeDialog);
    await view.whenStable();
    const dialog = view.componentInstance;
    const form = dialog['form'];
    dialog['assign']();
    expect(assign).not.toHaveBeenCalled();
    expect(list).toHaveBeenCalledWith({
      courseId: course.id,
      status: 'APPROVED',
      topicId: undefined,
      page: 0,
    });
    dialog['selectQuestion']('first', true);
    form.controls.topicId.setValue('topic');
    await view.whenStable();
    expect(list).toHaveBeenLastCalledWith({
      courseId: course.id,
      status: 'APPROVED',
      topicId: 'topic',
      page: 0,
    });
    expect(form.controls.questionIds.value).toEqual(['first']);
    expect(
      (view.nativeElement as HTMLElement)
        .querySelector('p[aria-live="polite"]')
        ?.textContent?.trim(),
    ).toBe('1 selected');
    form.controls.courseId.setValue(other.id);
    dialog['changeCourse']();
    expect(form.controls.questionIds.value).toEqual([]);
    expect(form.controls.topicId.value).toBe('');
    dialog['selectQuestion']('question', true);
    dialog['selectQuestion']('question', false);
    dialog['selectQuestion']('question', true);
    form.controls.title.setValue('  Review the leaf  ');
    form.controls.dueAt.setValue('2030-11-30T09:30');
    dialog['assign']();
    view.detectChanges();
    expect((view.nativeElement as HTMLElement).textContent).toContain(
      'A question is no longer approved.',
    );
    dialog['assign']();
    expect(assign).toHaveBeenLastCalledWith({
      courseId: other.id,
      studentId: sam.id,
      title: 'Review the leaf',
      questionIds: ['question'],
      dueAt: new Date('2030-11-30T09:30').toISOString(),
    });
    expect(close).toHaveBeenCalledExactlyOnceWith(practice());
  });
});
