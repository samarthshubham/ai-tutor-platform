import { TestBed } from '@angular/core/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ChatApi, CourseApi } from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import { of } from 'rxjs';
import { ChatPage } from './chat-page';

const conversation = {
  id: 'older',
  title: 'Roots and stems',
  courseId: 'science',
};

async function page(
  courses = [{ id: 'science', title: 'Science' }],
  url = '/chat',
) {
  const api = {
    list: vi.fn().mockReturnValue(of([conversation])),
    create: vi.fn().mockReturnValue(of({ id: 'newer' })),
    history: vi.fn().mockReturnValue(of([])),
    delete: vi.fn().mockReturnValue(of(undefined)),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        {
          path: 'chat',
          component: ChatPage,
          children: [{ path: ':conversationId', children: [] }],
        },
      ]),
      { provide: AuthService, useValue: {} },
      { provide: ChatApi, useValue: api },
      {
        provide: CourseApi,
        useValue: {
          list: () => of({ content: courses, page: 0, totalPages: 1 }),
        },
      },
    ],
  });
  const harness = await RouterTestingHarness.create(url);
  await harness.fixture.whenStable();
  harness.detectChanges();
  return { harness, api, element: harness.routeNativeElement as HTMLElement };
}

function button(element: ParentNode, label: string) {
  const result = Array.from(element.querySelectorAll('button')).find(
    (candidate) => candidate.textContent?.trim() === label,
  );
  if (!result) throw new Error(`Missing ${label} button`);
  return result;
}

describe('ChatPage', () => {
  it('loads the selected conversation on initial direct navigation', async () => {
    const { api, element } = await page(undefined, '/chat/older');
    expect(api.history).toHaveBeenCalledExactlyOnceWith('older');
    expect(element.querySelector('[aria-label="Messages"]')).not.toBeNull();
  });

  it('links the conversation list and opens a new conversation directly for a single course', async () => {
    const { element, harness, api } = await page();
    expect(element.querySelector('a')?.getAttribute('href')).toBe(
      '/chat/older',
    );
    button(element, 'New conversation').click();
    await harness.fixture.whenStable();
    expect(api.create).toHaveBeenCalledWith('science');
    expect(TestBed.inject(Router).url).toBe('/chat/newer');
    expect(api.history).toHaveBeenCalledWith('newer');
  });

  it('requires a course choice when the student has multiple courses', async () => {
    const { element, harness, api } = await page([
      { id: 'science', title: 'Science' },
      { id: 'english', title: 'English' },
    ]);
    button(element, 'New conversation').click();
    await harness.fixture.whenStable();
    expect(api.create).not.toHaveBeenCalled();
    expect(button(element, 'Start').disabled).toBe(true);
    const loader = TestbedHarnessEnvironment.loader(harness.fixture);
    const select = await loader.getHarness(MatSelectHarness);
    await select.clickOptions({ text: 'English' });
    button(element, 'Start').click();
    await harness.fixture.whenStable();
    expect(api.create).toHaveBeenCalledWith('english');
  });

  it('keeps the conversation on cancel and removes it after confirmation', async () => {
    const { harness, element, api } = await page();
    await harness.navigateByUrl('/chat/older', ChatPage);
    button(element, 'Delete').click();
    await harness.fixture.whenStable();
    button(
      document.querySelector('mat-dialog-container') as HTMLElement,
      'Cancel',
    ).click();
    await vi.waitFor(() =>
      expect(document.querySelector('mat-dialog-container')).toBeNull(),
    );
    expect(api.delete).not.toHaveBeenCalled();
    button(element, 'Delete').click();
    await harness.fixture.whenStable();
    button(
      document.querySelector('mat-dialog-container') as HTMLElement,
      'Delete',
    ).click();
    await vi.waitFor(() => expect(api.delete).toHaveBeenCalledWith('older'));
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(element.querySelector('a[href="/chat/older"]')).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/chat');
  });
});
