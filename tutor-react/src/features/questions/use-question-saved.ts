import { useQueryClient } from '@tanstack/react-query';
import type { Page, Question } from '../../api/models';

const QUESTIONS = ['questions'] as const;

export function useQuestionSaved() {
  const queryClient = useQueryClient();
  return async (question: Question) => {
    queryClient.setQueriesData<Page<Question>>(
      { queryKey: QUESTIONS },
      (page) =>
        page && {
          ...page,
          content: page.content.map((current) =>
            current.id === question.id ? question : current,
          ),
        },
    );
    await queryClient.invalidateQueries({ queryKey: QUESTIONS });
  };
}
