import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { MatPaginator, PageEvent } from '@angular/material/paginator';
import {
  AI_FEATURE_LABELS,
  AI_FEATURES,
  AI_OUTCOME_LABELS,
  AI_OUTCOMES,
  AiCall,
  AiCallOutcome,
  AiFeature,
  AiOpsApi,
  AiUsageRange,
  AiUsageRow,
  ApiError,
  Page,
} from '@tutor-web/api';
import {
  EmptyState,
  ErrorBanner,
  Loading,
  PageHeader,
  StatusChip,
  StatusTone,
} from '@tutor-web/ui';
import {
  catchError,
  map,
  merge,
  of,
  startWith,
  Subject,
  switchMap,
  tap,
} from 'rxjs';

type LoadState<T> =
  | { status: 'loading' }
  | { status: 'ready'; data: T }
  | { status: 'error'; error: ApiError };

@Component({
  selector: 'tp-admin-ai-usage',
  imports: [
    DatePipe,
    DecimalPipe,
    EmptyState,
    ErrorBanner,
    Loading,
    MatButton,
    MatFormField,
    MatInput,
    MatLabel,
    MatOption,
    MatPaginator,
    MatSelect,
    PageHeader,
    ReactiveFormsModule,
    StatusChip,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-ai-usage.html',
  styleUrl: './admin-ai-usage.scss',
})
export class AdminAiUsage {
  private readonly api = inject(AiOpsApi);
  private readonly usageRequests = new Subject<AiUsageRange>();
  private readonly callsRequests = new Subject<void>();
  private activeRange: AiUsageRange = {};
  private pageIndex = 0;

  protected readonly pageSize = 20;
  protected readonly features = AI_FEATURES;
  protected readonly outcomes = AI_OUTCOMES;
  protected readonly featureLabels = AI_FEATURE_LABELS;
  protected readonly outcomeLabels = AI_OUTCOME_LABELS;
  protected readonly outcomeTones: Record<AiCallOutcome, StatusTone> = {
    OK: 'success',
    INVALID_OUTPUT: 'error',
    TIMEOUT: 'warning',
    ERROR: 'error',
  };
  protected readonly usageState = signal<LoadState<AiUsageRow[]>>({
    status: 'loading',
  });
  protected readonly callsState = signal<LoadState<Page<AiCall>>>({
    status: 'loading',
  });
  protected readonly dateError = signal(false);
  protected readonly dates = new FormGroup({
    from: new FormControl('', { nonNullable: true }),
    to: new FormControl('', { nonNullable: true }),
  });
  protected readonly filters = new FormGroup({
    feature: new FormControl<AiFeature | ''>('', { nonNullable: true }),
    outcome: new FormControl<AiCallOutcome | ''>('', { nonNullable: true }),
  });

  constructor() {
    this.usageRequests
      .pipe(
        startWith(this.activeRange),
        tap(() => this.usageState.set({ status: 'loading' })),
        switchMap((range) =>
          this.api.usage(range).pipe(
            map((data): LoadState<AiUsageRow[]> => ({ status: 'ready', data })),
            catchError((error: ApiError) =>
              of<LoadState<AiUsageRow[]>>({ status: 'error', error }),
            ),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.usageState.set(state));

    merge(
      this.filters.valueChanges.pipe(tap(() => (this.pageIndex = 0))),
      this.callsRequests,
    )
      .pipe(
        startWith(null),
        tap(() => this.callsState.set({ status: 'loading' })),
        switchMap(() => {
          const { feature, outcome } = this.filters.getRawValue();
          return this.api
            .calls({
              feature: feature || undefined,
              outcome: outcome || undefined,
              page: this.pageIndex,
              size: this.pageSize,
            })
            .pipe(
              map(
                (data): LoadState<Page<AiCall>> => ({ status: 'ready', data }),
              ),
              catchError((error: ApiError) =>
                of<LoadState<Page<AiCall>>>({ status: 'error', error }),
              ),
            );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((state) => this.callsState.set(state));
  }

  protected applyDates(): void {
    const { from, to } = this.dates.getRawValue();
    this.dateError.set(!!from && !!to && from > to);
    if (this.dateError()) return;
    this.activeRange = {
      from: from ? `${from}T00:00:00Z` : undefined,
      to: to ? `${to}T23:59:59.999999Z` : undefined,
    };
    this.retryUsage();
  }

  protected retryUsage(): void {
    this.usageRequests.next(this.activeRange);
  }

  protected changePage(event: PageEvent): void {
    this.pageIndex = event.pageIndex;
    this.reloadCalls();
  }

  protected reloadCalls(): void {
    this.callsRequests.next();
  }
}
