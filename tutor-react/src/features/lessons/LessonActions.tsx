import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import { useState } from 'react';
import { Link as RouterLink } from 'react-router';
import type { LessonAction, StaffLesson } from '../../api/models';
import { useSession } from '../../auth/session-context';
import { MutationError } from '../../ui/MutationError';
import { RequestChangesDialog } from './RequestChangesDialog';
import { useLessonTransition } from './use-lesson-transition';

interface LessonActionsProps {
  lesson: StaffLesson;
  reviewOnly?: boolean;
  onChanged?: (lesson: StaffLesson) => void;
}

export function LessonActions({
  lesson,
  reviewOnly = false,
  onChanged,
}: LessonActionsProps) {
  const { user } = useSession();
  const [commenting, setCommenting] = useState(false);
  const transition = useLessonTransition(onChanged);
  const teacher = user.role === 'TEACHER';
  const canReview = user.role === 'ADMIN' && lesson.status === 'IN_REVIEW';
  const canArchive =
    !reviewOnly &&
    lesson.status !== 'ARCHIVED' &&
    (teacher || user.role === 'ADMIN');
  const run = (action: LessonAction, comment?: string) =>
    transition.mutate({
      id: lesson.id,
      action,
      ...(comment !== undefined && { comment }),
    });
  const busy = transition.isPending;

  const publish = (
    <Button variant="contained" disabled={busy} onClick={() => run('publish')}>
      Publish
    </Button>
  );

  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <MutationError mutation={transition} />
      <Box
        sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}
      >
        {teacher && lesson.status === 'DRAFT' && (
          <>
            <Button
              variant="outlined"
              component={RouterLink}
              to={`/lessons/${lesson.id}/edit`}
            >
              Edit draft
            </Button>
            <Button
              variant="contained"
              disabled={busy}
              onClick={() => run('submit')}
            >
              Submit for review
            </Button>
          </>
        )}
        {teacher && lesson.status === 'PUBLISHED' && (
          <Button
            variant="contained"
            disabled={busy}
            onClick={() => run('revise')}
          >
            Revise lesson
          </Button>
        )}
        {canReview && (
          <>
            {reviewOnly ? (
              <Button
                variant="outlined"
                component={RouterLink}
                to={`/lessons/${lesson.id}`}
              >
                Read
              </Button>
            ) : (
              publish
            )}
            <Button
              variant="outlined"
              disabled={busy}
              onClick={() => setCommenting(true)}
            >
              Request changes
            </Button>
            {reviewOnly && publish}
          </>
        )}
        {canArchive && (
          <Button disabled={busy} onClick={() => run('archive')}>
            Archive lesson
          </Button>
        )}
      </Box>
      <RequestChangesDialog
        open={commenting}
        lessonTitle={lesson.title}
        onClose={() => setCommenting(false)}
        onSend={(comment) => {
          setCommenting(false);
          run('request-changes', comment);
        }}
      />
    </Box>
  );
}
