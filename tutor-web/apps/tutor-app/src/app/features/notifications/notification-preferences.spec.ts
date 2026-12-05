import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NotificationApi, NotificationPreferences, Role } from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import { of, Subject, throwError } from 'rxjs';
import { NotificationPreferencesPage } from './notification-preferences';

describe('NotificationPreferencesPage', () => {
  const role = signal<Role>('PARENT');
  const preferences = vi.fn();
  const savePreferences = vi.fn();

  beforeEach(() => {
    role.set('PARENT');
    preferences.mockReset();
    savePreferences.mockReset();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { role } },
        {
          provide: NotificationApi,
          useValue: { preferences, savePreferences },
        },
      ],
    });
  });

  function render() {
    const fixture = TestBed.createComponent(NotificationPreferencesPage);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('saves the email switch and role-specific mute setting while preserving other saved types', () => {
    preferences.mockReturnValue(
      of({ emailEnabled: true, mutedTypes: ['LESSON_PUBLISHED'] }),
    );
    const response = new Subject<NotificationPreferences>();
    savePreferences.mockReturnValue(response);
    const { fixture, el } = render();
    expect(el.querySelector('h2')?.textContent).toContain('Preferences');
    const emailLabel = el
      .querySelector('[role="switch"]')
      ?.getAttribute('aria-labelledby');
    expect(el.querySelector(`#${emailLabel}`)?.textContent?.trim()).toBe(
      'Email notifications',
    );
    expect(el.querySelectorAll('mat-checkbox')).toHaveLength(1);
    expect(el.querySelector('mat-checkbox')?.textContent).toContain(
      'Practice graded',
    );
    el.querySelector<HTMLButtonElement>('button[role="switch"]')?.click();
    el.querySelector<HTMLInputElement>('input[type="checkbox"]')?.click();
    el.querySelector<HTMLFormElement>('form')?.dispatchEvent(
      new Event('submit'),
    );
    fixture.detectChanges();
    const value = {
      emailEnabled: false,
      mutedTypes: ['LESSON_PUBLISHED', 'SESSION_GRADED'],
    };
    expect(savePreferences).toHaveBeenCalledWith(value);
    expect(
      el.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled,
    ).toBe(true);

    response.next({ ...value, mutedTypes: ['LESSON_PUBLISHED'] });
    response.complete();
    fixture.detectChanges();
    expect(
      el.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked,
    ).toBe(false);
    expect(el.querySelector('[role="status"]')?.textContent).toContain(
      'Preferences saved',
    );
  });

  it('retries a failed load and shows preferences from the server', () => {
    preferences
      .mockReturnValueOnce(
        throwError(() => ({ message: 'Preferences unavailable' })),
      )
      .mockReturnValueOnce(
        of({ emailEnabled: false, mutedTypes: ['SESSION_GRADED'] }),
      );
    const { fixture, el } = render();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Preferences unavailable',
    );
    el.querySelector<HTMLButtonElement>('tp-error-banner button')?.click();
    fixture.detectChanges();
    expect(
      el.querySelector('[role="switch"]')?.getAttribute('aria-checked'),
    ).toBe('false');
    expect(
      el.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked,
    ).toBe(true);
  });

  it('shows a save failure and retries without losing edits', () => {
    preferences.mockReturnValue(of({ emailEnabled: true, mutedTypes: [] }));
    savePreferences
      .mockReturnValueOnce(throwError(() => ({ message: 'Could not save' })))
      .mockReturnValueOnce(of({ emailEnabled: false, mutedTypes: [] }));
    const { fixture, el } = render();
    el.querySelector<HTMLButtonElement>('[role="switch"]')?.click();
    el.querySelector<HTMLFormElement>('form')?.dispatchEvent(
      new Event('submit'),
    );
    fixture.detectChanges();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Could not save',
    );
    el.querySelector<HTMLButtonElement>('tp-error-banner button')?.click();
    fixture.detectChanges();
    expect(savePreferences).toHaveBeenNthCalledWith(2, {
      emailEnabled: false,
      mutedTypes: [],
    });
    expect(el.querySelector('[role="status"]')?.textContent).toContain(
      'Preferences saved',
    );
  });
});
