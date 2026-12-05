import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiError, HealthApi } from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import { ErrorBanner, Loading, PageHeader, StatusChip } from '@tutor-web/ui';

@Component({
  selector: 'tp-home',
  imports: [ErrorBanner, Loading, PageHeader, StatusChip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let currentUser = user();
    <tp-page-header
      [title]="currentUser ? 'Welcome, ' + currentUser.displayName : 'Home'"
      subtitle="Your role’s pages will appear in the menu. Until then, here is the system status."
    />
    @if (error(); as error) {
      <tp-error-banner [error]="error" (retry)="load()" />
    } @else if (apiStatus(); as apiStatus) {
      <div class="status-row">
        <strong>API</strong>
        <tp-status-chip
          data-testid="api-status"
          [tone]="apiStatus === 'UP' ? 'success' : 'error'"
          >{{ apiStatus === 'UP' ? 'Up' : apiStatus }}</tp-status-chip
        >
      </div>
    } @else {
      <tp-loading label="Checking the API…" />
    }
    @if (currentUser) {
      <div class="status-row">
        <strong>Signed in as</strong>
        <span>{{ currentUser.username }}</span>
      </div>
    }
  `,
  styles: `
    :host {
      box-sizing: border-box;
      display: block;
      width: min(100%, 560px);
      min-height: min(590px, 75dvh);
      margin-inline: auto;
      padding: clamp(var(--tp-space-16), 4vw, var(--tp-space-32));
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--tp-radius-card);
      background: var(--mat-sys-surface);
    }
    .status-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: var(--tp-space-8);
      min-height: 24px;
      margin-block-end: var(--tp-space-8);
      padding: var(--tp-space-12) var(--tp-space-16);
      border-radius: var(--tp-radius-control);
      background: var(--mat-sys-surface-container-high);
      color: var(--mat-sys-on-surface-variant);
      overflow-wrap: anywhere;
    }
    .status-row strong {
      color: var(--mat-sys-on-surface);
    }
    tp-error-banner {
      display: block;
      margin-block-end: var(--tp-space-8);
    }
  `,
})
export class Home {
  private readonly healthApi = inject(HealthApi);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly user = inject(AuthService).user;
  protected readonly apiStatus = signal<string | null>(null);
  protected readonly error = signal<ApiError | null>(null);

  constructor() {
    this.load();
  }

  protected load(): void {
    this.apiStatus.set(null);
    this.error.set(null);
    this.healthApi
      .get()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (health) => this.apiStatus.set(health.status),
        error: (error: ApiError) => this.error.set(error),
      });
  }
}
