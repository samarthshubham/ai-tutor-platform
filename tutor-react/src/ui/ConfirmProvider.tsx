import { lazy, Suspense, useRef, useState, type ReactNode } from 'react';
import { ConfirmContext, type ConfirmOptions } from './confirm-context';

const ConfirmDialog = lazy(() =>
  import('./ConfirmDialog').then((m) => ({ default: m.ConfirmDialog })),
);

interface PendingConfirm extends ConfirmOptions {
  resolve: (confirmed: boolean) => void;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const [open, setOpen] = useState(false);
  const settled = useRef(false);

  const confirm = (options: ConfirmOptions) =>
    new Promise<boolean>((resolve) => {
      settled.current = false;
      setPending({ ...options, resolve });
      setOpen(true);
    });

  const close = (confirmed: boolean) => {
    if (pending && !settled.current) {
      settled.current = true;
      pending.resolve(confirmed);
    }
    setOpen(false);
  };

  return (
    <ConfirmContext value={confirm}>
      {children}
      {pending && (
        <Suspense fallback={null}>
          <ConfirmDialog
            open={open}
            options={pending}
            onClose={close}
            onExited={() => setPending(null)}
          />
        </Suspense>
      )}
    </ConfirmContext>
  );
}
