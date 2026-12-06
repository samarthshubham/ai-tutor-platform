import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import {
  MatFormField,
  MatLabel,
  MatPrefix,
} from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatPaginator, PageEvent } from '@angular/material/paginator';
import {
  ApiError,
  Page,
  RelationshipApi,
  ROLES,
  Role,
  User,
  UserApi,
  roleLabel,
} from '@tutor-web/api';
import {
  EmptyState,
  ErrorBanner,
  Loading,
  PageHeader,
  StatusChip,
} from '@tutor-web/ui';
import {
  catchError,
  debounceTime,
  filter,
  forkJoin,
  from,
  map,
  merge,
  mergeMap,
  of,
  startWith,
  Subject,
  switchMap,
  tap,
  toArray,
} from 'rxjs';
import {
  LINKABLE_ROLES,
  UserLinksDialog,
  UserLinksDialogData,
} from './user-links-dialog';
import { ROLE_TONES, UserAvatar } from './user-avatar';
import { resourceError } from '../shared/resource-error';

type UsersState =
  | { status: 'loading' }
  | { status: 'error'; error: ApiError }
  | { status: 'ready'; page: Page<User> };

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;

@Component({
  selector: 'tp-admin-users',
  imports: [
    EmptyState,
    ErrorBanner,
    Loading,
    MatButton,
    MatFormField,
    MatInput,
    MatLabel,
    MatIcon,
    MatPaginator,
    MatPrefix,
    PageHeader,
    ReactiveFormsModule,
    StatusChip,
    UserAvatar,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-users.html',
  styleUrl: './admin-users.scss',
})
export class AdminUsers {
  private readonly relationships = inject(RelationshipApi);
  private readonly userApi = inject(UserApi);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reload = new Subject<void>();
  private pageIndex = 0;

  protected readonly roles = ['', ...ROLES] as const;
  protected readonly roleLabel = roleLabel;
  protected readonly roleTones = ROLE_TONES;
  protected readonly linkError = resourceError;
  protected readonly filters = new FormGroup({
    role: new FormControl<Role | ''>('', { nonNullable: true }),
    q: new FormControl('', { nonNullable: true }),
  });
  protected readonly state = signal<UsersState>({ status: 'loading' });
  protected readonly readyPage = computed(() => {
    const state = this.state();
    return state.status === 'ready' ? state.page : null;
  });
  protected readonly linkSummaries = rxResource({
    params: () => this.readyPage()?.content,
    stream: ({ params: users }) =>
      from(users).pipe(
        filter((user) => this.canManageLinks(user)),
        mergeMap(
          (user) =>
            this.linkSummary(user).pipe(
              map((summary) => [user.id, summary] as const),
            ),
          6,
        ),
        toArray(),
        map((entries) => Object.fromEntries(entries)),
      ),
  });

  constructor() {
    merge(
      this.filters.controls.role.valueChanges.pipe(
        tap(() => (this.pageIndex = 0)),
      ),
      this.filters.controls.q.valueChanges.pipe(
        debounceTime(SEARCH_DEBOUNCE_MS),
        tap(() => (this.pageIndex = 0)),
      ),
      this.reload,
    )
      .pipe(
        startWith(null),
        tap(() => this.state.set({ status: 'loading' })),
        switchMap(() => this.fetchPage()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((state) => this.state.set(state));
  }

  protected errorState(): ApiError | null {
    const state = this.state();
    return state.status === 'error' ? state.error : null;
  }

  protected selectRole(role: Role | ''): void {
    if (role !== this.filters.controls.role.value) {
      this.filters.controls.role.setValue(role);
    }
  }

  protected retry(): void {
    this.reload.next();
  }

  protected changePage(event: PageEvent): void {
    this.pageIndex = event.pageIndex;
    this.reload.next();
  }

  protected canManageLinks(user: User): boolean {
    return LINKABLE_ROLES.includes(user.role);
  }

  protected manageLinks(user: User): void {
    const data: UserLinksDialogData = { user };
    const ref = this.dialog.open(UserLinksDialog, {
      data,
      width: '500px',
      maxWidth: 'calc(100vw - 32px)',
    });
    const dialog = ref.componentInstance;
    ref
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (dialog.linksChanged()) this.linkSummaries.reload();
      });
  }

  private linkSummary(user: User) {
    const size = 1;
    if (user.role === 'PARENT') {
      return this.relationships
        .listGuardianLinks({ parentId: user.id, size })
        .pipe(
          map(
            ({ totalElements: count }) =>
              linkCount(count, 'child', 'children') || 'No links',
          ),
        );
    }
    if (user.role === 'TUTOR') {
      return this.relationships
        .listTutorAssignments({ tutorId: user.id, size })
        .pipe(
          map(
            ({ totalElements: count }) =>
              linkCount(count, 'student') || 'No links',
          ),
        );
    }
    const query = { studentId: user.id, size };
    return forkJoin({
      guardians: this.relationships.listGuardianLinks(query),
      tutors: this.relationships.listTutorAssignments(query),
    }).pipe(
      map(
        ({ guardians, tutors }) =>
          [
            linkCount(guardians.totalElements, 'guardian'),
            linkCount(tutors.totalElements, 'tutor'),
          ]
            .filter(Boolean)
            .join(' · ') || 'No links',
      ),
    );
  }

  private fetchPage() {
    const { role, q } = this.filters.getRawValue();
    return this.userApi
      .list({
        role: role === '' ? undefined : role,
        q: q.trim(),
        page: this.pageIndex,
        size: PAGE_SIZE,
      })
      .pipe(
        map((page): UsersState => ({ status: 'ready', page })),
        catchError((error: ApiError) =>
          of<UsersState>({ status: 'error', error }),
        ),
      );
  }
}

function linkCount(
  count: number,
  singular: string,
  plural = singular + 's',
): string {
  return count ? `${count} ${count === 1 ? singular : plural}` : '';
}
