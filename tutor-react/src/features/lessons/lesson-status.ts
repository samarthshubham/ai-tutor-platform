import type { Lesson, LessonStatus, StaffLesson } from '../../api/models';
import type { StatusTone } from '../../ui/StatusChip';

const LESSON_STATUS_LABEL: Record<LessonStatus, string> = {
  DRAFT: 'Draft',
  IN_REVIEW: 'In review',
  PUBLISHED: 'Published',
  ARCHIVED: 'Archived',
};

const LESSON_STATUS_TONE: Record<LessonStatus, StatusTone> = {
  DRAFT: 'neutral',
  IN_REVIEW: 'info',
  PUBLISHED: 'success',
  ARCHIVED: 'neutral',
};

export function lessonStatusChip(
  lesson: Pick<StaffLesson, 'status' | 'reviewComment'>,
): { label: string; tone: StatusTone } {
  if (lesson.status === 'DRAFT' && lesson.reviewComment) {
    return { label: 'Changes requested', tone: 'warning' };
  }
  return {
    label: LESSON_STATUS_LABEL[lesson.status],
    tone: LESSON_STATUS_TONE[lesson.status],
  };
}

export function isStaffLesson(lesson: Lesson): lesson is StaffLesson {
  return 'status' in lesson;
}

export function indexedVersion(lesson: StaffLesson): number | null {
  return lesson.status === 'ARCHIVED' ? null : lesson.publishedVersion;
}
