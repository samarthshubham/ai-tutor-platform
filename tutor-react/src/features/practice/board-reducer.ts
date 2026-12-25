import type { ApiError } from '../../api/errors';
import type {
  DraftAnswer,
  PracticeAttempt,
  PracticeSession,
} from '../../api/models';

export interface DraftState {
  answer: DraftAnswer;
  savedAt: string | null;
  dirty: boolean;
  saving: boolean;
  failed: boolean;
}

export interface BoardState {
  session: PracticeSession;
  index: number;
  drafts: Record<string, DraftState>;
  busy: boolean;
  error: ApiError | null;
}

export type BoardAction =
  | { type: 'select'; index: number }
  | { type: 'edit'; id: string; answer: DraftAnswer }
  | { type: 'saving'; id: string }
  | { type: 'saved'; id: string; savedAt: string; clean: boolean }
  | { type: 'saveFailed'; id: string }
  | { type: 'submitting' }
  | { type: 'submitted' }
  | { type: 'attempt'; attempt: PracticeAttempt }
  | { type: 'session'; session: PracticeSession }
  | { type: 'error'; error: ApiError | null };

export function initialBoard(session: PracticeSession): BoardState {
  const drafts: Record<string, DraftState> = {};
  for (const { attempt } of session.items) {
    if (attempt.status === 'DRAFT') {
      drafts[attempt.id] = {
        answer: {
          draftText: attempt.draftText,
          selectedOption: attempt.selectedOption,
        },
        savedAt: attempt.draftSavedAt,
        dirty: false,
        saving: false,
        failed: false,
      };
    }
  }
  return { session, index: 0, drafts, busy: false, error: null };
}

function updateDraft(
  state: BoardState,
  id: string,
  change: (draft: DraftState) => DraftState,
): BoardState {
  const draft = state.drafts[id];
  return draft
    ? { ...state, drafts: { ...state.drafts, [id]: change(draft) } }
    : state;
}

export function boardReducer(
  state: BoardState,
  action: BoardAction,
): BoardState {
  switch (action.type) {
    case 'select':
      return { ...state, index: action.index };
    case 'edit':
      return updateDraft(state, action.id, (draft) => ({
        ...draft,
        answer: action.answer,
        dirty: true,
      }));
    case 'saving':
      return updateDraft(state, action.id, (draft) => ({
        ...draft,
        saving: true,
        failed: false,
      }));
    case 'saved':
      return updateDraft(state, action.id, (draft) => ({
        ...draft,
        savedAt: action.savedAt,
        saving: !action.clean,
        dirty: action.clean ? false : draft.dirty,
      }));
    case 'saveFailed':
      return updateDraft(state, action.id, (draft) => ({
        ...draft,
        saving: false,
        failed: true,
      }));
    case 'submitting':
      return { ...state, busy: true, error: null };
    case 'submitted':
      return { ...state, busy: false };
    case 'attempt':
      return {
        ...state,
        session: {
          ...state.session,
          items: state.session.items.map((item) =>
            item.attempt.id === action.attempt.id
              ? { ...item, attempt: action.attempt }
              : item,
          ),
        },
      };
    case 'session':
      return { ...state, session: action.session };
    case 'error':
      return { ...state, error: action.error };
  }
}

export function draftStatus(draft: DraftState | undefined) {
  if (draft?.failed) {
    return { label: 'Not saved', tone: 'error' as const };
  }
  return draft && (draft.dirty || draft.savedAt)
    ? { label: 'Draft', tone: 'warning' as const }
    : { label: 'Not started', tone: 'neutral' as const };
}
