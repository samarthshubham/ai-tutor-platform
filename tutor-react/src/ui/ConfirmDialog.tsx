import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Icon from '@mui/material/Icon';
import type { ConfirmOptions } from './confirm-context';
import { radius } from './theme';

interface ConfirmDialogProps {
  open: boolean;
  options: ConfirmOptions;
  onClose: (confirmed: boolean) => void;
  onExited: () => void;
}

export function ConfirmDialog({
  open,
  options,
  onClose,
  onExited,
}: ConfirmDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={() => onClose(false)}
      aria-labelledby="confirm-title"
      aria-describedby="confirm-message"
      slotProps={{
        paper: { sx: { width: 420, maxWidth: 'calc(100vw - 32px)' } },
        transition: { onExited },
      }}
    >
      {options.icon && (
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
          <Icon>{options.icon}</Icon>
        </Box>
      )}
      <DialogTitle id="confirm-title">{options.title}</DialogTitle>
      <DialogContent id="confirm-message">{options.message}</DialogContent>
      <DialogActions>
        <Button onClick={() => onClose(false)}>{options.cancelLabel}</Button>
        <Button variant="contained" color="error" onClick={() => onClose(true)}>
          {options.confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
