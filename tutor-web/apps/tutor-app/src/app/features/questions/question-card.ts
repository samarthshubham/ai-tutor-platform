import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  Injector,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MatCard,
  MatCardContent,
  MatCardActions,
} from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { Question, QuestionApi, QuestionReviewAction } from '@tutor-web/api';
import { StatusChip, StatusTone, ErrorBanner } from '@tutor-web/ui';
import { Mutation } from '../shared/mutation';
import { QuestionDialog } from './question-dialog';
import { DIFFICULTY_LABELS, STATUS_LABEL, TYPE_LABEL } from './question-labels';

@Component({
  selector: 'tp-question-card',
  imports: [
    ErrorBanner,
    MatButton,
    StatusChip,
    MatCard,
    MatCardContent,
    MatCardActions,
    MatFormField,
    MatLabel,
    MatInput,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './question-card.html',
  styleUrl: './question-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuestionCard {
  private readonly destroyRef = inject(DestroyRef);
  private readonly reasonInput =
    viewChild<ElementRef<HTMLTextAreaElement>>('reasonInput');
  private readonly injector = inject(Injector);
  private readonly api = inject(QuestionApi);
  private readonly dialogs = inject(MatDialog);
  readonly question = input.required<Question>();
  readonly editable = input(false);
  readonly changed = output<Question>();
  protected readonly mutation = new Mutation();
  protected readonly rejecting = signal(false);
  protected readonly reason = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.maxLength(500)],
  });
  protected readonly statusTone = {
    DRAFT: 'warning',
    APPROVED: 'success',
    REJECTED: 'error',
    RETIRED: 'neutral',
  } satisfies Record<Question['status'], StatusTone>;
  protected readonly statusLabel = STATUS_LABEL;
  protected readonly typeLabel = TYPE_LABEL;
  protected readonly difficulty = DIFFICULTY_LABELS;
  protected readonly letters = ['A', 'B', 'C', 'D'];
  protected readonly marks = computed(() =>
    (this.question().rubric ?? []).reduce(
      (total, { maxPoints }) => total + maxPoints,
      0,
    ),
  );

  protected edit(): void {
    this.dialogs
      .open<QuestionDialog, { question: Question }, Question>(QuestionDialog, {
        data: { question: this.question() },
        width: '40rem',
        maxWidth: '95vw',
      })
      .afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((value) => {
        if (value) this.changed.emit(value);
      });
  }

  protected showReject(): void {
    this.reason.reset();
    this.mutation.clear();
    this.rejecting.set(true);
    afterNextRender(() => this.reasonInput()?.nativeElement.focus(), {
      injector: this.injector,
    });
  }

  protected reject(event: SubmitEvent): void {
    event.preventDefault();
    this.review('reject');
  }

  protected review(action: QuestionReviewAction): void {
    const reason = this.reason.value.trim();
    if (action === 'reject' && (!reason || this.reason.invalid)) return;
    const id = this.question().id;
    this.mutation.run(
      () =>
        this.api.review(id, action, action === 'reject' ? reason : undefined),
      (value) => {
        this.rejecting.set(false);
        this.changed.emit(value);
      },
    );
  }

  protected shortcuts(event: KeyboardEvent): void {
    if (
      event.target !== event.currentTarget ||
      event.repeat ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      !this.editable() ||
      this.mutation.busy() ||
      this.question().status !== 'DRAFT'
    )
      return;

    switch (event.key.toLowerCase()) {
      case 'a':
        event.preventDefault();
        this.review('approve');
        break;
      case 'r':
        event.preventDefault();
        this.showReject();
        break;
    }
  }
}
