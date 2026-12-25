import { useEffect, useRef, type Dispatch } from 'react';
import type { DraftAnswer } from '../../api/models';
import { practiceApi } from '../../api/practice-api';
import type { BoardAction, DraftState } from './board-reducer';

export const AUTOSAVE_DELAY = 1_500;

interface PendingDraft {
  answer: DraftAnswer;
  dirty: boolean;
  timer?: ReturnType<typeof setTimeout> | undefined;
  pending?: Promise<boolean> | undefined;
}

export interface DraftAutosave {
  edit: (id: string, answer: DraftAnswer) => void;
  flush: (id: string) => Promise<boolean>;
  flushAll: () => Promise<boolean>;
  answer: (id: string) => DraftAnswer | undefined;
}

export function useDraftAutosave(
  initial: Record<string, DraftState>,
  dispatch: Dispatch<BoardAction>,
): DraftAutosave {
  const drafts = useRef<Map<string, PendingDraft> | null>(null);
  const mounted = useRef(true);

  const all = () => {
    drafts.current ??= new Map(
      Object.entries(initial).map(([id, draft]) => [
        id,
        { answer: draft.answer, dirty: false },
      ]),
    );
    return drafts.current;
  };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      for (const draft of drafts.current?.values() ?? []) {
        clearTimeout(draft.timer);
      }
    };
  }, []);

  const saveLatest = async (
    id: string,
    draft: PendingDraft,
  ): Promise<boolean> => {
    try {
      while (draft.dirty) {
        const answer = draft.answer;
        const { draftSavedAt } = await practiceApi.saveDraft(id, answer);
        const clean = draft.answer === answer;
        if (clean) {
          draft.dirty = false;
        }
        if (mounted.current) {
          dispatch({ type: 'saved', id, savedAt: draftSavedAt, clean });
        }
      }
      return true;
    } catch {
      if (mounted.current) {
        dispatch({ type: 'saveFailed', id });
      }
      return false;
    }
  };

  const flush = (id: string): Promise<boolean> => {
    const draft = all().get(id);
    if (!draft) {
      return Promise.resolve(true);
    }
    clearTimeout(draft.timer);
    if (draft.pending) {
      return draft.pending;
    }
    if (!draft.dirty) {
      return Promise.resolve(true);
    }
    dispatch({ type: 'saving', id });
    draft.pending = saveLatest(id, draft).finally(() => {
      draft.pending = undefined;
    });
    return draft.pending;
  };

  return {
    edit: (id, answer) => {
      const draft = all().get(id);
      if (!draft) {
        return;
      }
      draft.answer = answer;
      draft.dirty = true;
      dispatch({ type: 'edit', id, answer });
      clearTimeout(draft.timer);
      draft.timer = setTimeout(() => void flush(id), AUTOSAVE_DELAY);
    },
    flush,
    flushAll: async () => {
      const results = await Promise.all(
        [...all().keys()].map((id) => flush(id)),
      );
      return results.every(Boolean);
    },
    answer: (id) => all().get(id)?.answer,
  };
}
