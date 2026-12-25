import { useEffect, useEffectEvent } from 'react';
import { useBlocker } from 'react-router';
import { useConfirm, type ConfirmOptions } from '../ui/confirm-context';

export function useUnsavedChangesBlocker(
  dirty: boolean,
  options: ConfirmOptions,
): void {
  const blocker = useBlocker(dirty);
  const confirm = useConfirm();

  const askToLeave = useEffectEvent(async () => {
    if (await confirm(options)) {
      blocker.proceed?.();
    } else {
      blocker.reset?.();
    }
  });

  useEffect(() => {
    if (blocker.state === 'blocked') {
      void askToLeave();
    }
  }, [blocker.state]);

  useEffect(() => {
    if (!dirty) {
      return;
    }
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
}
