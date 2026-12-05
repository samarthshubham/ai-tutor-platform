import { BreakpointObserver } from '@angular/cdk/layout';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import {
  MatListItem,
  MatListItemIcon,
  MatListItemTitle,
  MatNavList,
} from '@angular/material/list';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import {
  MatSidenav,
  MatSidenavContainer,
  MatSidenavContent,
} from '@angular/material/sidenav';
import { MatToolbar } from '@angular/material/toolbar';
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { roleLabel } from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import { ErrorBanner, Loading } from '@tutor-web/ui';
import { filter, map } from 'rxjs';
import { NotificationBell } from './features/notifications/notification-bell';
import { navigationFor } from './navigation';

@Component({
  selector: 'tp-root',
  imports: [
    ErrorBanner,
    Loading,
    MatButton,
    MatIcon,
    MatIconButton,
    MatListItem,
    MatListItemIcon,
    MatListItemTitle,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    MatNavList,
    MatSidenav,
    MatSidenavContainer,
    MatSidenavContent,
    MatToolbar,
    NotificationBell,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly navigation = computed(() => {
    const role = this.auth.role();
    return role === null ? [] : navigationFor(role, this.router.config);
  });
  protected readonly roleLabel = computed(() => {
    const role = this.auth.role();
    return role === null ? '' : roleLabel(role);
  });
  private readonly toggleButton = viewChild('toggle', {
    read: ElementRef<HTMLButtonElement>,
  });
  private phoneNavigationTrigger?: HTMLButtonElement;
  protected readonly compact = toSignal(
    inject(BreakpointObserver)
      .observe('(width < 768px)')
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );
  private readonly drawer = viewChild(MatSidenav);
  private readonly finishedNavigation = this.router.events.pipe(
    filter((event) => event instanceof NavigationEnd),
  );
  private readonly location = toSignal(
    this.finishedNavigation.pipe(map((event) => event.urlAfterRedirects)),
    { initialValue: this.router.url },
  );
  protected readonly pageLabel = computed(() => {
    const current = this.router.parseUrl(this.location()).root.children[
      'primary'
    ];
    const path =
      '/' + (current?.segments.map((segment) => segment.path).join('/') ?? '');
    const item = this.navigation().find((entry) => entry.path === path);
    if (item) return item.label;

    let route = this.router.routerState.snapshot.root;
    while (route.firstChild) route = route.firstChild;
    return route.title?.replace(/ · AI Tutor$/, '') ?? 'Home';
  });
  protected readonly initials = computed(() =>
    (this.auth.user()?.displayName ?? '')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => Array.from(part)[0] ?? '')
      .join('')
      .toLocaleUpperCase(),
  );

  constructor() {
    this.finishedNavigation
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.closePhoneNavigation());
  }

  protected closePhoneNavigation(): void {
    if (this.compact()) void this.drawer()?.close();
  }

  protected togglePhoneNavigation(): void {
    const drawer = this.drawer();
    if (!drawer) return;

    if (!drawer.opened) {
      this.phoneNavigationTrigger = this.toggleButton()?.nativeElement;
    }
    void drawer.toggle();
  }

  protected restoreNavigationFocus(): void {
    const trigger = this.phoneNavigationTrigger;
    this.phoneNavigationTrigger = undefined;
    if (this.compact() && trigger?.isConnected) trigger.focus();
  }

  protected reload(): void {
    window.location.reload();
  }
}
