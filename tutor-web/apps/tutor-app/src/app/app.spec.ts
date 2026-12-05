import { BreakpointObserver } from '@angular/cdk/layout';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSidenav } from '@angular/material/sidenav';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { ApiError, CourseApi, HealthApi, Role, User } from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import { BehaviorSubject, filter, firstValueFrom, of } from 'rxjs';
import { assert } from 'vitest';
import { App } from './app';
import { appRoutes } from './app.routes';

const NAMES: Record<Role, string> = {
  ADMIN: 'Ada Admin',
  TEACHER: 'Tara Teacher',
  TUTOR: 'Uma Tutor',
  STUDENT: 'Sam Student',
  PARENT: 'Pat Parent',
};

function userWithRole(role: Role): User {
  return {
    id: `id-${role}`,
    username: role.toLowerCase(),
    displayName: NAMES[role],
    email: null,
    role,
    schoolId: 's1',
  };
}

describe('App shell', () => {
  function authFor(role: Role | null) {
    const user = signal(role === null ? null : userWithRole(role));
    return {
      user,
      role: signal(role),
      checking: signal(false),
      error: signal<ApiError | null>(null),
      whenReady: () => of(role !== null),
      login: vi.fn(),
      logout: vi.fn(),
      takeReturnUrl: () => null,
    };
  }

  async function render(role: Role | null, url = '/home', compact = false) {
    const auth = authFor(role);
    const breakpoint = new BehaviorSubject({ matches: compact });
    TestBed.configureTestingModule({
      providers: [
        {
          provide: BreakpointObserver,
          useValue: { observe: () => breakpoint },
        },
        provideRouter(appRoutes),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: CourseApi,
          useValue: { list: () => of({ content: [], page: 0, totalPages: 0 }) },
        },
        { provide: AuthService, useValue: auth },
        { provide: HealthApi, useValue: { get: () => of({ status: 'UP' }) } },
      ],
    });
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl(url);
    await fixture.whenStable();
    return {
      fixture,
      auth,
      breakpoint,
      el: fixture.nativeElement as HTMLElement,
    };
  }

  const links = (el: HTMLElement) =>
    Array.from(
      el.querySelectorAll<HTMLAnchorElement>(
        'mat-nav-list[aria-label="Main navigation"] a',
      ),
    );

  it('should show the brand, current page, and signed-in account', async () => {
    const { el } = await render('TEACHER');

    expect(el.querySelector('.brand')?.textContent).toContain('AI Tutor');
    expect(
      el.querySelector('[aria-label="Breadcrumb"]')?.textContent,
    ).toContain('Home');
    expect(el.querySelector('.account-trigger .avatar')?.textContent).toBe(
      'TT',
    );
    expect(
      el.querySelector('[data-testid="user-menu"]')?.textContent,
    ).toContain('Tara Teacher');
  });

  it('should show the role and a sign out item in the user menu', async () => {
    const { fixture, auth, el } = await render('TEACHER');

    el.querySelector<HTMLButtonElement>('[data-testid="user-menu"]')?.click();
    await fixture.whenStable();

    const panel = document.querySelector('.mat-mdc-menu-panel');
    expect(panel?.querySelector('[data-testid="user-role"]')?.textContent).toBe(
      'Teacher',
    );
    expect(panel?.querySelector('a[mat-menu-item]')?.getAttribute('href')).toBe(
      '/notifications',
    );
    panel?.querySelector<HTMLButtonElement>('button[mat-menu-item]')?.click();
    expect(auth.logout).toHaveBeenCalled();
  });

  it.each([
    ['ADMIN', ['Users', 'Lesson review', 'Courses', 'AI usage']],
    ['TEACHER', ['Courses', 'Question bank', 'Class progress']],
    ['TUTOR', ['My students', 'Question bank']],
    ['STUDENT', ['My courses', 'Practice', 'Progress', 'Tutor chat']],
    ['PARENT', ['My children']],
  ] as [Role, string[]][])(
    'should show the navigation of %s',
    async (role, labels) => {
      const { el } = await render(role);

      expect(links(el).map((link) => link.textContent?.trim())).toEqual(labels);
    },
  );

  it('should mark the current page', async () => {
    const { el } = await render('TEACHER', '/courses');

    expect(links(el)[0].getAttribute('aria-current')).toBe('page');
  });

  it('should show the home page and its API status', async () => {
    const { el } = await render('TEACHER');

    expect(el.querySelector('main tp-home')).not.toBeNull();
    expect(
      el.querySelector('[data-testid="api-status"]')?.textContent?.trim(),
    ).toBe('Up');
  });

  it('should show the forbidden page for a teacher on /admin/users', async () => {
    const { el } = await render('TEACHER', '/admin/users');

    expect(TestBed.inject(Router).url).toBe('/forbidden');
    expect(el.querySelector('main tp-forbidden')).not.toBeNull();
  });

  it('should open the users screen for an admin', async () => {
    const { el } = await render('ADMIN', '/admin/users');

    expect(el.querySelector('main tp-admin-users')).not.toBeNull();
  });

  it('should send unknown routes to the role home', async () => {
    await render('TEACHER', '/does-not-exist');

    expect(TestBed.inject(Router).url).toBe('/courses');
  });

  it('should show a loading state instead of the shell without a user', async () => {
    const { el } = await render(null, '/');

    expect(
      el.querySelector('main .brand-mark')?.getAttribute('data-symbol'),
    ).toBe('school');
    expect(el.querySelector('tp-loading')?.textContent).toContain(
      'Checking your session…',
    );
    expect(el.querySelector('mat-toolbar')).toBeNull();
    expect(el.querySelector('mat-nav-list')).toBeNull();
  });

  it('should show the error banner when the user could not be loaded', async () => {
    const { fixture, auth, el } = await render(null, '/');
    auth.error.set({ status: 503, code: 'UNAVAILABLE', message: 'API down' });
    await fixture.whenStable();

    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'API down',
    );
    expect(el.querySelector('[role="alert"] button')?.textContent?.trim()).toBe(
      'Retry',
    );
    expect(el.querySelector('tp-loading')).toBeNull();
  });

  it('should start closed and toggle the phone side navigation', async () => {
    const { fixture, el } = await render('TEACHER', '/home', true);
    const toggle = el.querySelector<HTMLButtonElement>(
      'button[aria-label="Toggle navigation"]',
    );
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');

    toggle?.click();
    await fixture.whenStable();
    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    expect(el.querySelector('mat-sidenav')?.classList).toContain(
      'mat-drawer-over',
    );

    el.querySelector<HTMLButtonElement>(
      'button[aria-label="Close navigation"]',
    )?.click();
    await fixture.whenStable();
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
  });

  it('should close phone side navigation after a route change', async () => {
    const { fixture, el } = await render('TEACHER', '/home', true);
    const toggle = el.querySelector<HTMLButtonElement>(
      'button[aria-label="Toggle navigation"]',
    );
    toggle?.click();
    await fixture.whenStable();

    await TestBed.inject(Router).navigateByUrl('/courses');
    await fixture.whenStable();
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
  });

  it('should return focus to the phone navigation button on Escape', async () => {
    const { fixture, el } = await render('TEACHER', '/home', true);
    const toggle = el.querySelector<HTMLButtonElement>(
      'button[aria-label="Toggle navigation"]',
    );
    assert(toggle);
    const close = el.querySelector<HTMLButtonElement>(
      'button[aria-label="Close navigation"]',
    );
    assert(close);

    toggle.click();
    await fixture.whenStable();
    close.focus();
    close.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        keyCode: 27,
        bubbles: true,
      }),
    );
    await vi.waitFor(() => {
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
      expect(document.activeElement).toBe(toggle);
    });
  });

  it('should keep focus in the page when the desktop drawer closes on resize', async () => {
    const { fixture, el, breakpoint } = await render('TEACHER');
    const drawer = fixture.debugElement
      .query(By.directive(MatSidenav))
      .injector.get(MatSidenav);
    const content = el.querySelector('main');
    assert(content);
    expect(drawer.opened).toBe(true);
    content.focus();
    expect(document.activeElement).toBe(content);

    const closed = firstValueFrom(
      drawer.openedChange.pipe(filter((open) => !open)),
    );
    breakpoint.next({ matches: true });
    await fixture.whenStable();
    await closed;
    expect(drawer.opened).toBe(false);
    expect(document.activeElement).toBe(content);
  });

  it('should return focus to the account button on Escape', async () => {
    const { fixture, el } = await render('TEACHER');
    const trigger = el.querySelector<HTMLButtonElement>(
      '[data-testid="user-menu"]',
    );
    assert(trigger);
    trigger.click();
    await fixture.whenStable();
    const item = document.querySelector<HTMLElement>('[role="menuitem"]');
    assert(item);
    item.focus();
    item.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        keyCode: 27,
        bubbles: true,
      }),
    );
    await vi.waitFor(() => {
      expect(document.querySelector('[role="menu"]')).toBeNull();
      expect(document.activeElement).toBe(trigger);
    });
  });

  it('should offer a skip link to the main content', async () => {
    const { el } = await render('TEACHER');

    expect(el.querySelector('a.skip-link')?.getAttribute('href')).toBe(
      '#main-content',
    );
    expect(el.querySelector('main#main-content')).not.toBeNull();
  });
});
