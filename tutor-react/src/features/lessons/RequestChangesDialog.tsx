import { zodResolver } from '@hookform/resolvers/zod';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { textField } from '../../ui/form';

const COMMENT_LIMIT = 2000;

const commentSchema = z.object({
  comment: z
    .string()
    .max(COMMENT_LIMIT)
    .refine((value) => value.trim()),
});

interface RequestChangesDialogProps {
  open: boolean;
  lessonTitle: string;
  onClose: () => void;
  onSend: (comment: string) => void;
}

export function RequestChangesDialog({
  open,
  lessonTitle,
  onClose,
  onSend,
}: RequestChangesDialogProps) {
  const { register, control, handleSubmit, formState, reset } = useForm({
    mode: 'onChange',
    resolver: zodResolver(commentSchema),
    defaultValues: { comment: '' },
  });
  const length = useWatch({ control, name: 'comment' }).length;
  const send = handleSubmit(({ comment }) => onSend(comment.trim()));

  return (
    <Dialog
      open={open}
      onClose={onClose}
      aria-labelledby="request-changes-title"
      fullWidth
      maxWidth="sm"
      slotProps={{ transition: { onExited: () => reset() } }}
    >
      <form noValidate onSubmit={(event) => void send(event)}>
        <DialogTitle id="request-changes-title">Request changes</DialogTitle>
        <DialogContent>
          <Typography color="text.secondary" sx={{ mb: 4 }}>
            “{lessonTitle}” goes back to the author with your comment.
          </Typography>
          <TextField
            label="Reviewer comment"
            multiline
            rows={5}
            required
            fullWidth
            slotProps={{ htmlInput: { maxLength: COMMENT_LIMIT } }}
            {...textField(register('comment'))}
          />
          <Typography
            aria-live="polite"
            color="text.secondary"
            variant="caption"
            component="p"
            sx={{ mt: 1, textAlign: 'end' }}
          >
            {length} / {COMMENT_LIMIT}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            type="submit"
            variant="contained"
            disabled={!formState.isValid}
          >
            Send back
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
