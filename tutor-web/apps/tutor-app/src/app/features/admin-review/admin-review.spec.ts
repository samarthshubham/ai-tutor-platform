import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CourseApi, LessonApi } from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import { of, Subject } from 'rxjs';
import { AdminReview } from './admin-review';

describe('AdminReview', () => {
  it('loads, retries, lists and refreshes the review queue', async () => {
    const pending = new Subject();
    const api = {
      reviewQueue: vi
        .fn()
        .mockReturnValueOnce(pending)
        .mockReturnValueOnce(
          of({
            content: [
              {
                id: 'l',
                title: 'Plants',
                status: 'IN_REVIEW',
                courseId: 'c',
                topicId: 't',
                authorId: 'teacher',
                updatedAt: '2026-09-07T12:00:00Z',
                bodyMarkdown: '## Leaves make sugars',
              },
            ],
            totalElements: 1,
            page: 0,
            totalPages: 2,
          }),
        )
        .mockReturnValue(of({ content: [], page: 0, totalPages: 0 })),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { role: signal('ADMIN') } },
        { provide: LessonApi, useValue: api },
        {
          provide: CourseApi,
          useValue: {
            get: () =>
              of({
                title: 'Plant systems',
                teacherId: 'teacher',
                teacherName: 'Tara Teacher',
                topics: [{ id: 't', name: 'Photosynthesis' }],
              }),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(AdminReview);
    const component = fixture.componentInstance;
    const element = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    expect(element.querySelector('tp-loading')).not.toBeNull();
    pending.error({
      status: 503,
      code: 'UNAVAILABLE',
      message: 'Queue unavailable',
    });
    await fixture.whenStable();
    expect(element.querySelector('tp-error-banner')?.textContent).toContain(
      'Queue unavailable',
    );
    element.querySelector<HTMLButtonElement>('tp-error-banner button')?.click();
    await fixture.whenStable();
    expect(
      element.querySelector('a[href="/lessons/l"]')?.textContent,
    ).toContain('Read');
    expect(element.querySelector('mat-card h2')?.textContent).toContain(
      'Plants',
    );
    expect(
      element.querySelector('mat-card p')?.textContent?.replace(/\s+/g, ' '),
    ).toContain('Plant systems · Photosynthesis · Tara Teacher');
    expect(element.querySelector('mat-card')?.textContent).toContain('3 words');
    expect(element.querySelector('tp-status-chip')?.textContent).toContain(
      '1 waiting',
    );
    component.page.set(1);
    await fixture.whenStable();
    expect(api.reviewQueue).toHaveBeenLastCalledWith(1);
    component.refresh();
    await fixture.whenStable();
    expect(element.textContent).toContain('No lessons to review');
    expect(api.reviewQueue).toHaveBeenLastCalledWith(0);
  });
});
