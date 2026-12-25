import { useMutation, useQueryClient } from '@tanstack/react-query';
import { lessonApi } from '../../api/lesson-api';
import type { LessonAction, StaffLesson } from '../../api/models';
import { queryKeys } from '../../api/query-keys';

interface Transition {
  action: LessonAction;
  comment?: string;
}

export function useLessonTransition(onChanged?: (lesson: StaffLesson) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action, comment }: Transition & { id: string }) =>
      lessonApi.transition(id, action, comment),
    onSuccess: async (result) => {
      queryClient.setQueryData(queryKeys.lesson(result.id), result);
      onChanged?.(result);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.reviewQueueAll }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.courseLessons(result.courseId),
        }),
      ]);
    },
  });
}
