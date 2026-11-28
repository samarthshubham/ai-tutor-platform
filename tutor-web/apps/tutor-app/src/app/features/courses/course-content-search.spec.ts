import { TestBed } from '@angular/core/testing';
import { ContentApi, ContentSearchResult } from '@tutor-web/api';
import { of, Subject, throwError } from 'rxjs';
import { CourseContentSearch } from './course-content-search';

describe('CourseContentSearch', () => {
  it('searches within the course and renders loading, result, empty and error states', async () => {
    const search = vi.fn();
    const pending = new Subject<ContentSearchResult[]>();
    search.mockReturnValueOnce(pending);
    TestBed.configureTestingModule({
      providers: [{ provide: ContentApi, useValue: { search } }],
    });
    const fixture = TestBed.createComponent(CourseContentSearch);
    fixture.componentRef.setInput('courseId', 'c');
    const element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    const query = fixture.componentInstance.form.controls.query;
    const submit = element.querySelector<HTMLButtonElement>(
      'button[type="submit"]',
    );
    query.setValue('  ');
    fixture.detectChanges();
    expect(submit?.disabled).toBe(true);
    expect(search).not.toHaveBeenCalled();

    query.setValue('  leaves  ');
    fixture.detectChanges();
    submit?.click();
    fixture.detectChanges();
    expect(search).toHaveBeenCalledExactlyOnceWith({
      courseId: 'c',
      query: 'leaves',
    });
    expect(element.querySelector('tp-loading')).not.toBeNull();
    expect(submit?.disabled).toBe(true);

    pending.next([
      {
        chunkId: 'chunk',
        lessonId: 'l',
        lessonTitle: 'Photosynthesis',
        topicId: 't',
        score: 0.875,
        text: 'Leaves use light.',
      },
    ]);
    pending.complete();
    await fixture.whenStable();
    expect(element.querySelector('mat-card-title')?.textContent).toContain(
      'Photosynthesis',
    );
    expect(element.querySelector('mat-card-content')?.textContent).toContain(
      'Score 0.875',
    );
    expect(element.querySelector('.passage')?.textContent).toBe(
      'Leaves use light.',
    );

    search.mockReturnValueOnce(of([]));
    submit?.click();
    await fixture.whenStable();
    expect(element.querySelector('tp-empty-state')?.textContent).toContain(
      'No matching passages',
    );

    search.mockReturnValueOnce(
      throwError(() => ({
        status: 503,
        code: 'UNAVAILABLE',
        message: 'Search unavailable',
      })),
    );
    submit?.click();
    await fixture.whenStable();
    expect(element.querySelector('tp-error-banner')?.textContent).toContain(
      'Search unavailable',
    );

    search.mockReturnValueOnce(of([]));
    element.querySelector<HTMLButtonElement>('tp-error-banner button')?.click();
    await fixture.whenStable();
    expect(element.querySelector('tp-empty-state')).not.toBeNull();
    expect(search).toHaveBeenLastCalledWith({ courseId: 'c', query: 'leaves' });
  });
});
