import { DatePipe, DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  OnInit,
  signal,
  viewChild,
  ElementRef,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import {
  ApiError,
  PracticeApi,
  PracticeAttempt,
  PracticeItem,
  PracticeSession,
} from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import {
  StatusChip,
  StatusTone,
  confirmDestructiveAction,
  ErrorBanner,
  PageHeader,
} from '@tutor-web/ui';
import { firstValueFrom, Subscription, switchMap, take } from 'rxjs';
import { TYPE_LABEL } from '../questions/question-labels';
import { Markdown } from '../lessons/markdown';
import { ChoiceResult } from './choice-result';
import { DraftAutosave } from './draft-autosave';
import { awaitsGrade, gradeUpdates } from './grade-updates';
import { GradeDetails } from './grade-details';

@Component({
  selector: 'tp-writing-board',
  imports: [
    ChoiceResult,
    DatePipe,
    ErrorBanner,
    GradeDetails,
    Markdown,
    MatButton,
    MatIcon,
    StatusChip,
    MatFormField,
    MatInput,
    MatLabel,
    PageHeader,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './writing-board.html',
  styleUrl: './practice.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [DraftAutosave],
  host: {
    '(document:visibilitychange)': 'saveWhenHidden()',
    '(window:beforeunload)': 'beforeUnload($event)',
  },
})
export class WritingBoard implements OnInit {
  private readonly api = inject(PracticeApi);
  private readonly auth = inject(AuthService);
  private readonly document = inject(DOCUMENT);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private readonly focusTarget =
    viewChild<ElementRef<HTMLHeadingElement>>('questionHeading');
  private updates?: Subscription;
  readonly initial = input.required<PracticeSession>();
  protected readonly drafts = inject(DraftAutosave);
  protected readonly session = signal<PracticeSession | null>(null);
  protected readonly index = signal(0);
  protected readonly typeLabel = TYPE_LABEL;
  protected readonly active = computed(
    () => this.session()?.items[this.index()],
  );
  protected readonly text = new FormControl('', { nonNullable: true });
  protected readonly choice = new FormControl<number | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<ApiError | null>(null);
  protected readonly wordCount = computed(
    () => this.words().trim().split(/\s+/).filter(Boolean).length,
  );
  private readonly words = signal('');
  protected readonly answeredCount = computed(
    () =>
      this.session()?.items.filter(({ attempt }) => attempt.status !== 'DRAFT')
        .length ?? 0,
  );
  protected readonly hasDrafts = computed(() =>
    this.session()?.items.some(({ attempt }) => attempt.status === 'DRAFT'),
  );

  ngOnInit(): void {
    const session = this.initial();
    this.session.set(session);
    session.items
      .filter(({ attempt }) => attempt.status === 'DRAFT')
      .forEach(({ attempt }) => this.drafts.register(attempt));
    this.loadFields();
    this.text.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => {
        this.words.set(value);
        this.edit({ draftText: value, selectedOption: null });
      });
    this.choice.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((selectedOption) => {
        this.edit({ draftText: null, selectedOption });
      });
    this.watch(session);
  }

  protected select(index: number): void {
    const previous = this.active()?.attempt;
    if (previous?.status === 'DRAFT') void this.drafts.flush(previous.id);
    this.index.set(index);
    this.loadFields();
    this.focusTarget()?.nativeElement.focus();
  }

  protected status({ attempt }: PracticeItem): {
    label: string;
    tone: StatusTone;
  } {
    if (attempt.status === 'DRAFT') {
      const draft = this.drafts.state(attempt.id);
      if (draft?.failed()) return { label: 'Not saved', tone: 'error' };
      return draft?.dirty() || draft?.savedAt()
        ? { label: 'Draft', tone: 'warning' }
        : { label: 'Not started', tone: 'neutral' };
    }
    if (attempt.status === 'GRADING')
      return { label: 'Submitted', tone: 'info' };
    return attempt.status === 'GRADED'
      ? { label: 'Graded', tone: 'success' }
      : { label: 'Grading failed', tone: 'error' };
  }

  protected excerpt({ question }: PracticeItem): string {
    return question.stem.replace(/[*_`#>]/g, '').trim();
  }

  protected async submit(item?: PracticeItem): Promise<void> {
    const session = this.session();
    if (!session || this.busy() || (item && item.attempt.status !== 'DRAFT'))
      return;
    this.busy.set(true);
    this.error.set(null);
    this.updates?.unsubscribe();
    this.text.disable({ emitEvent: false });
    this.choice.disable({ emitEvent: false });
    try {
      if (item) {
        const id = item.attempt.id;
        const draft = this.drafts.state(id);
        if (!draft || !(await this.drafts.flush(id))) return;
        const attempt = await this.request(this.api.submit(id, draft.answer));
        this.replaceAttempt(attempt);
        if (attempt.status === 'GRADED') await this.refresh();
      } else if (await this.drafts.flushAll()) {
        this.session.set(await this.request(this.api.submitAll(session.id)));
      }
    } catch (error) {
      if (this.destroyRef.destroyed) return;
      const failure = error as ApiError;
      if (failure.status === 409 || failure.status === 0) await this.refresh();
      this.error.set(failure);
    } finally {
      if (!this.destroyRef.destroyed) {
        this.busy.set(false);
        this.loadFields();
        const latest = this.session();
        if (latest) this.watch(latest);
      }
    }
  }

  protected async refresh(): Promise<void> {
    const session = this.session();
    if (!session) return;
    try {
      this.session.set(await this.request(this.api.session(session.id)));
      this.error.set(null);
    } catch (error) {
      if (!this.destroyRef.destroyed) this.error.set(error as ApiError);
    }
  }

  protected saveWhenHidden(): void {
    if (this.document.visibilityState === 'hidden') void this.drafts.flushAll();
  }

  protected beforeUnload(event: BeforeUnloadEvent): void {
    if (this.drafts.hasUnsaved() || this.busy()) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  async canLeave(): Promise<boolean> {
    if (this.busy()) return false;
    if (await this.drafts.flushAll()) return true;
    return firstValueFrom(
      confirmDestructiveAction(this.dialog, {
        title: 'Leave without saving?',
        message: 'Your answer has unsaved changes. Leave anyway?',
        cancelLabel: 'Stay',
        confirmLabel: 'Leave',
      }),
    );
  }

  private edit(answer: {
    draftText: string | null;
    selectedOption: number | null;
  }): void {
    const item = this.active();
    if (item?.attempt.status === 'DRAFT')
      this.drafts.edit(item.attempt.id, answer);
  }

  private loadFields(): void {
    const item = this.active();
    if (!item) return;
    const draft = this.drafts.state(item.attempt.id)?.answer;
    const text = draft?.draftText ?? '';
    this.text.setValue(text, { emitEvent: false });
    this.words.set(text);
    this.choice.setValue(draft?.selectedOption ?? null, { emitEvent: false });
    if (this.busy()) {
      this.text.disable({ emitEvent: false });
      this.choice.disable({ emitEvent: false });
    } else {
      this.text.enable({ emitEvent: false });
      this.choice.enable({ emitEvent: false });
    }
  }

  private replaceAttempt(attempt: PracticeAttempt): void {
    this.session.update(
      (session) =>
        session && {
          ...session,
          items: session.items.map((item) =>
            item.attempt.id === attempt.id ? { ...item, attempt } : item,
          ),
        },
    );
  }

  private watch(session: PracticeSession): void {
    this.updates?.unsubscribe();
    if (!awaitsGrade(session)) return;
    const events = this.auth.accessToken().pipe(
      take(1),
      switchMap((token) => this.api.events(session.id, token)),
    );
    this.updates = gradeUpdates(events, () => this.api.session(session.id))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((updated) => this.session.set(updated));
  }

  private request<T>(request: import('rxjs').Observable<T>): Promise<T> {
    return firstValueFrom(request.pipe(takeUntilDestroyed(this.destroyRef)));
  }
}
