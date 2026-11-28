import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ContentApi, CourseApi, LessonApi, QuestionApi } from '@tutor-web/api';
import { of } from 'rxjs';
import { job, page, question } from '../questions/question-test-data';
import { QuestionGenerate } from './question-generate';

function render(indexStatus = 'INDEXED') {
  const start = vi
    .fn()
    .mockReturnValueOnce(
      of({ ...job, status: 'FAILED', error: 'Try after the lesson is ready.' }),
    )
    .mockReturnValueOnce(
      of({ ...job, status: 'DONE', createdCount: 1, skippedDuplicates: 2 }),
    );
  const list = vi.fn().mockReturnValue(of(page([question])));
  const courses = [
    {
      id: question.courseId,
      title: 'Plant science',
      status: 'ACTIVE',
      topics: [{ id: question.topicId, name: 'Roots' }],
    },
  ];
  const lessons = [
    {
      id: question.lessonId,
      title: 'Plant roots',
      publishedVersion: 1,
      topicId: question.topicId,
      status: 'PUBLISHED',
    },
    {
      id: 'unpublished',
      title: 'Draft lesson',
      publishedVersion: null,
      status: 'DRAFT',
    },
  ];
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: QuestionApi, useValue: { start, list } },
      { provide: CourseApi, useValue: { list: () => of(page(courses)) } },
      { provide: LessonApi, useValue: { list: () => of(page(lessons)) } },
      {
        provide: ContentApi,
        useValue: {
          indexStatus: () =>
            of({
              lessonId: question.lessonId,
              version: 1,
              status: indexStatus,
            }),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(QuestionGenerate);
  const element = fixture.nativeElement as HTMLElement;
  const select = (field: string, value: string) => {
    const input = element.querySelector<HTMLSelectElement>(
      `select[formControlName="${field}"]`,
    );
    if (!input) throw new Error(`Missing generation field ${field}`);
    input.value = value;
    input.dispatchEvent(new Event('change'));
  };
  const button = (text: string) =>
    Array.from(element.querySelectorAll('button')).find(
      (item) => item.textContent?.trim() === text,
    );
  const chooseLesson = async () => {
    await fixture.whenStable();
    select('courseId', question.courseId);
    await fixture.whenStable();
    select('lessonId', question.lessonId as string);
    await fixture.whenStable();
  };
  return { fixture, element, button, chooseLesson, list, start };
}

describe('QuestionGenerate', () => {
  it('checks the selected publication and disables Start before it is indexed', async () => {
    const { element, button, chooseLesson, start } = render('INDEXING');
    await chooseLesson();
    expect(element.textContent).not.toContain('Draft lesson');
    expect(element.textContent).toContain('must finish indexing');
    expect(button('Start')?.disabled).toBe(true);
    expect(start).not.toHaveBeenCalled();
  });

  it('retries a failed job and requests only questions created by the completed job', async () => {
    const { fixture, element, button, chooseLesson, list, start } = render();
    await chooseLesson();
    expect(button('Start')?.disabled).toBe(false);
    button('Start')?.click();
    await fixture.whenStable();
    expect(element.textContent).toContain('Try after the lesson is ready.');
    button('Try again')?.click();
    await fixture.whenStable();
    expect(start).toHaveBeenCalledTimes(2);
    expect(start).toHaveBeenCalledWith({
      lessonId: question.lessonId,
      topicId: question.topicId,
      count: 5,
      type: 'MCQ',
      difficulty: 3,
    });
    expect(list).toHaveBeenCalledExactlyOnceWith({ generationJobId: job.id });
    expect(element.textContent).toContain('2 duplicates skipped');
    expect(element.querySelector('tp-question-card')?.textContent).toContain(
      question.stem,
    );
  });
});
