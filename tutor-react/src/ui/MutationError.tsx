import type { UseMutationResult } from '@tanstack/react-query';
import { asApiError } from '../api/errors';
import { ErrorBanner } from './ErrorBanner';

interface MutationErrorProps<TVariables> {
  mutation: Pick<
    UseMutationResult<unknown, unknown, TVariables>,
    'error' | 'variables' | 'mutate'
  >;
}

export function MutationError<TVariables>({
  mutation,
}: MutationErrorProps<TVariables>) {
  if (mutation.error === null) {
    return null;
  }
  return (
    <ErrorBanner
      error={asApiError(mutation.error)}
      onRetry={() => mutation.mutate(mutation.variables as TVariables)}
    />
  );
}
