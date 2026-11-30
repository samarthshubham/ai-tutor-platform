import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DraftAnswer, PracticeApi, PracticeAttempt } from '@tutor-web/api';
import { firstValueFrom } from 'rxjs';

class Draft {
  constructor(attempt: PracticeAttempt) {
    this.answer = {
      draftText: attempt.draftText,
      selectedOption: attempt.selectedOption,
    };
    this.savedAt.set(attempt.draftSavedAt);
  }

  answer: DraftAnswer;
  readonly savedAt = signal<string | null>(null);
  readonly dirty = signal(false);
  readonly saving = signal(false);
  readonly failed = signal(false);
  timer?: ReturnType<typeof setTimeout>;
  pending?: Promise<boolean>;
}

@Injectable()
export class DraftAutosave {
  private readonly api = inject(PracticeApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly drafts = new Map<string, Draft>();

  constructor() {
    this.destroyRef.onDestroy(() => {
      for (const draft of this.drafts.values()) clearTimeout(draft.timer);
    });
  }

  register(attempt: PracticeAttempt): void {
    this.drafts.set(attempt.id, new Draft(attempt));
  }

  state(id: string) {
    return this.drafts.get(id);
  }

  edit(id: string, answer: DraftAnswer): void {
    const draft = this.drafts.get(id);
    if (!draft) return;
    draft.answer = answer;
    draft.dirty.set(true);
    clearTimeout(draft.timer);
    draft.timer = setTimeout(() => void this.flush(id), 1500);
  }

  flush(id: string): Promise<boolean> {
    const draft = this.drafts.get(id);
    if (!draft) return Promise.resolve(true);
    clearTimeout(draft.timer);
    if (draft.pending) return draft.pending;
    if (!draft.dirty()) return Promise.resolve(true);

    draft.saving.set(true);
    draft.failed.set(false);
    draft.pending = this.saveLatest(id, draft).finally(() => {
      draft.saving.set(false);
      draft.pending = undefined;
    });
    return draft.pending;
  }

  async flushAll(): Promise<boolean> {
    const results = await Promise.all(
      [...this.drafts.keys()].map((id) => this.flush(id)),
    );
    return results.every(Boolean);
  }

  hasUnsaved(): boolean {
    return [...this.drafts.values()].some((draft) => draft.dirty());
  }

  private async saveLatest(id: string, draft: Draft): Promise<boolean> {
    try {
      while (draft.dirty()) {
        const answer = draft.answer;
        const result = await firstValueFrom(
          this.api
            .saveDraft(id, answer)
            .pipe(takeUntilDestroyed(this.destroyRef)),
        );
        draft.savedAt.set(result.draftSavedAt);
        if (draft.answer === answer) draft.dirty.set(false);
      }
      return true;
    } catch {
      if (!this.destroyRef.destroyed) draft.failed.set(true);
      return false;
    }
  }
}
