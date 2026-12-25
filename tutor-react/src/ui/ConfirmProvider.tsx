import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Icon from '@mui/material/Icon';
import { useRef, useState, type ReactNode } from 'react';
import { ConfirmContext, type ConfirmOptions } from './confirm-context';
import { radius } from './theme';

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
      <Dialog
        open={open}
        onClose={() => close(false)}
        aria-labelledby="confirm-title"
        aria-describedby="confirm-message"
        slotProps={{
          paper: { sx: { width: 420, maxWidth: 'calc(100vw - 32px)' } },
          transition: { onExited: () => setPending(null) },
        }}
      >
        {pending?.icon && (
          <Box
            aria-hidden="true"
            sx={{
              display: 'grid',
              placeItems: 'center',
              width: 44,
              height: 44,
              mt: 6,
              mx: 6,
              borderRadius: `${radius.control}px`,
              bgcolor: 'rgba(var(--mui-palette-error-mainChannel) / 0.16)',
              color: 'error.main',
            }}
          >
            <Icon>{pending.icon}</Icon>
          </Box>
        )}
        <DialogTitle id="confirm-title">{pending?.title}</DialogTitle>
        <DialogContent id="confirm-message">{pending?.message}</DialogContent>
        <DialogActions>
          <Button onClick={() => close(false)}>{pending?.cancelLabel}</Button>
          <Button variant="contained" color="error" onClick={() => close(true)}>
            {pending?.confirmLabel}
          </Button>
        </DialogActions>
      </Dialog>
    </ConfirmContext>
  );
}
