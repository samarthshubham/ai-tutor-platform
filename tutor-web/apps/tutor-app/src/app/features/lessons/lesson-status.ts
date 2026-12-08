import { LessonStatus, StaffLesson } from '@tutor-web/api';
import { StatusTone } from '@tutor-web/ui';

export const LESSON_STATUS_LABEL: Record<LessonStatus, string> = {
  DRAFT: 'Draft',
  IN_REVIEW: 'In review',
  PUBLISHED: 'Published',
  ARCHIVED: 'Archived',
};

export const LESSON_STATUS_TONE: Record<LessonStatus, StatusTone> = {
  DRAFT: 'neutral',
  IN_REVIEW: 'info',
  PUBLISHED: 'success',
  ARCHIVED: 'neutral',
};

export function lessonStatusChip(
  lesson: Pick<StaffLesson, 'status' | 'reviewComment'>,
): { label: string; tone: StatusTone } {
  if (lesson.status === 'DRAFT' && lesson.reviewComment)
    return { label: 'Changes requested', tone: 'warning' };
  return {
    label: LESSON_STATUS_LABEL[lesson.status],
    tone: LESSON_STATUS_TONE[lesson.status],
  };
}
