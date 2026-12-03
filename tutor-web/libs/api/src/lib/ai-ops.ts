export const AI_FEATURES = [
  'PING',
  'INDEXING',
  'SEARCH',
  'QUESTION_GEN',
  'GRADING',
  'CHAT',
  'CHAT_GUARD',
] as const;
export type AiFeature = (typeof AI_FEATURES)[number];

export const AI_OUTCOMES = [
  'OK',
  'INVALID_OUTPUT',
  'TIMEOUT',
  'ERROR',
] as const;
export type AiCallOutcome = (typeof AI_OUTCOMES)[number];

export const AI_FEATURE_LABELS: Record<AiFeature, string> = {
  PING: 'Provider check',
  INDEXING: 'Lesson indexing',
  SEARCH: 'Lesson search',
  QUESTION_GEN: 'Question generation',
  GRADING: 'Grading',
  CHAT: 'Tutor chat',
  CHAT_GUARD: 'Answer guard',
};

export const AI_OUTCOME_LABELS: Record<AiCallOutcome, string> = {
  OK: 'Success',
  INVALID_OUTPUT: 'Invalid output',
  TIMEOUT: 'Timeout',
  ERROR: 'Error',
};

export interface AiUsageRange {
  from?: string;
  to?: string;
}

export interface AiUsageRow {
  feature: AiFeature;
  calls: number;
  failures: number;
  promptTokens: number;
  completionTokens: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
}

export interface AiCallQuery {
  feature?: AiFeature;
  outcome?: AiCallOutcome;
  page?: number;
  size?: number;
}

export interface AiCall {
  id: string;
  feature: AiFeature;
  promptVersion: string | null;
  provider: string;
  model: string;
  userId: string | null;
  promptTokens: number | null;
  completionTokens: number | null;
  latencyMs: number;
  outcome: AiCallOutcome;
  error: string | null;
  createdAt: string;
}
