import {
  Component,
  lazy,
  Suspense,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ConfirmContext, type ConfirmOptions } from './confirm-context';

const ConfirmDialog = lazy(() =>
  import('./ConfirmDialog').then((m) => ({ default: m.ConfirmDialog })),
);

class DialogLoadBoundary extends Component<{
  children: ReactNode;
  onError: () => void;
}> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error) {
    console.error(error);
    this.props.onError();
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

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
        <DialogLoadBoundary
          onError={() => {
            close(false);
            setPending(null);
          }}
        >
          <Suspense fallback={null}>
            <ConfirmDialog
              open={open}
              options={pending}
              onClose={close}
              onExited={() => setPending(null)}
            />
          </Suspense>
        </DialogLoadBoundary>
      )}
    </ConfirmContext>
  );
}
