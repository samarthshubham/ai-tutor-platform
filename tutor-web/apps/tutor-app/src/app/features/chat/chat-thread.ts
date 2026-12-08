import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { ApiError, ChatApi, ChatEvent, ChatSource } from '@tutor-web/api';
import { AuthService } from '@tutor-web/auth';
import { EmptyState, ErrorBanner, Loading } from '@tutor-web/ui';
import { Subscription, switchMap, take, takeWhile } from 'rxjs';
import { Markdown } from '../lessons/markdown';
import { resourceError } from '../shared/resource-error';

interface Turn {
  id: number;
  prompt: string;
  reply: string;
  status: 'streaming' | 'done' | 'stopped' | 'error';
  sources: ChatSource[];
  error?: string;
}

const interrupted = 'The reply ended unexpectedly.';

@Component({
  selector: 'tp-chat-thread',
  imports: [
    EmptyState,
    ErrorBanner,
    Loading,
    Markdown,
    MatButton,
    MatFormField,
    MatIcon,
    MatInput,
    MatLabel,
    ReactiveFormsModule,
    RouterLink,
  ],
  templateUrl: './chat-thread.html',
  styleUrl: './chat-thread.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatThread {
  private readonly api = inject(ChatApi);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly transcript =
    viewChild<ElementRef<HTMLElement>>('transcript');
  private readonly action = viewChild<unknown, ElementRef<HTMLButtonElement>>(
    'action',
    {
      read: ElementRef,
    },
  );
  private request?: Subscription;
  private nextTurnId = 0;
  private followTail = true;

  readonly conversationId = input.required<string>();
  readonly disabled = input(false);
  readonly activity = output<void>();
  readonly streaming = signal(false);
  protected readonly turns = signal<Turn[]>([]);
  protected readonly announcement = signal('');
  protected readonly error = resourceError;
  protected readonly history = rxResource({
    params: () => this.conversationId(),
    stream: ({ params: id }) => this.api.history(id),
  });
  protected readonly message = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.maxLength(2000)],
  });

  constructor() {
    afterRenderEffect(() => {
      this.history.hasValue();
      this.turns();
      const transcript = this.transcript()?.nativeElement;
      if (transcript && this.followTail) {
        transcript.scrollTop = transcript.scrollHeight;
      }
    });
  }

  protected onScroll(event: Event): void {
    const viewport = event.currentTarget as HTMLElement;
    this.followTail =
      viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight <= 4;
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    if (this.send()) this.action()?.nativeElement.focus();
  }

  protected send(): boolean {
    const prompt = this.message.value.trim();
    if (!prompt || this.message.invalid || this.disabled() || this.streaming())
      return false;

    const turn: Turn = {
      id: this.nextTurnId++,
      prompt,
      reply: '',
      status: 'streaming',
      sources: [],
    };
    this.message.reset();
    this.followTail = true;
    this.turns.update((turns) => [...turns, turn]);
    this.stream(turn);
    return true;
  }

  protected stop(): void {
    this.request?.unsubscribe();
    this.finish({ status: 'stopped' });
  }

  protected retry(turn: Turn): void {
    if (this.disabled() || this.streaming()) return;

    this.updateTurn({ reply: '', error: undefined, status: 'streaming' });
    this.action()?.nativeElement.focus();
    this.stream(turn);
  }

  private stream(turn: Turn): void {
    this.announcement.set('');
    this.streaming.set(true);
    this.message.disable();
    this.request = this.auth
      .accessToken()
      .pipe(
        take(1),
        switchMap((token) =>
          this.api.send(this.conversationId(), turn.prompt, token),
        ),
        takeWhile(({ event }) => event === 'token', true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (event) => this.onEvent(event),
        error: (error: ApiError) =>
          this.finish({ status: 'error', error: replyError(error) }),
        complete: () => {
          if (this.streaming() && !this.destroyRef.destroyed) {
            this.finish({ status: 'error', error: interrupted });
          }
        },
      });
  }

  private onEvent(event: ChatEvent): void {
    if (!this.streaming()) return;
    const turn = this.turns().at(-1);
    switch (event.event) {
      case 'token':
        this.updateTurn({ reply: (turn?.reply ?? '') + event.data.text });
        break;
      case 'done':
        this.finish({ status: 'done', sources: event.data.sources });
        this.announcement.set(turn?.reply ?? '');
        break;
      case 'error':
        this.finish({ status: 'error', error: event.data.message });
        break;
    }
  }

  private finish(changes: Partial<Turn>): void {
    this.updateTurn(changes);
    this.streaming.set(false);
    this.message.enable();
    this.activity.emit();
  }

  private updateTurn(changes: Partial<Turn>): void {
    this.turns.update((turns) =>
      turns.map((turn, index) =>
        index === turns.length - 1 ? { ...turn, ...changes } : turn,
      ),
    );
  }
}

function replyError(error: ApiError): string {
  if (error?.status === 429) {
    const seconds = error.retryAfterSeconds;
    const wait =
      seconds === undefined
        ? ''
        : ` Try again in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`;
    return `You're sending messages too quickly.${wait}`;
  }
  return (typeof error?.status === 'number' && error.message) || interrupted;
}
