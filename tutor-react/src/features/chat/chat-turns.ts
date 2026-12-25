import type { ApiError } from '../../api/errors';
import type { ChatSource } from '../../api/models';

export interface Turn {
  id: number;
  prompt: string;
  reply: string;
  status: 'streaming' | 'done' | 'stopped' | 'error';
  sources: ChatSource[];
  error?: string | undefined;
}

export const INTERRUPTED = 'The reply ended unexpectedly.';

export function replyError(error: unknown): string {
  const failure = error as Partial<ApiError> | undefined;
  if (failure?.status === 429) {
    const seconds = failure.retryAfterSeconds;
    const wait =
      seconds === undefined
        ? ''
        : ` Try again in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`;
    return `You're sending messages too quickly.${wait}`;
  }
  return (
    (typeof failure?.status === 'number' && failure.message) || INTERRUPTED
  );
}
