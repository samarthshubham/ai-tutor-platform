import { z } from 'zod';
import { QUESTION_TYPES } from '../../api/models';

export const MESSAGES = {
  stem: 'Enter a question of 10 to 2,000 characters.',
  options: 'Enter four distinct answer options.',
  correctOption: 'Choose the correct answer.',
  referenceAnswer: 'Enter a reference answer.',
  rubric: 'Enter a criterion and a whole number from 1 to 10 for each row.',
  courseId: 'Choose a course.',
  topicId: 'Choose a topic.',
} as const;

export const RUBRIC_LIMIT = 6;

export function questionSchema(creating: boolean) {
  return z
    .object({
      courseId: z.string(),
      topicId: z.string(),
      lessonId: z.string(),
      type: z.enum(QUESTION_TYPES),
      difficulty: z.number().int().min(1).max(5),
      stem: z
        .string()
        .max(2000, MESSAGES.stem)
        .refine((value) => value.trim().length >= 10, MESSAGES.stem),
      options: z.array(z.string()),
      correctOption: z.number(),
      referenceAnswer: z.string(),
      rubric: z.array(
        z.object({
          criterion: z.string(),
          maxPoints: z.union([z.number(), z.nan()]),
        }),
      ),
    })
    .superRefine((value, context) => {
      if (creating && !value.courseId) {
        context.addIssue({
          code: 'custom',
          path: ['courseId'],
          message: MESSAGES.courseId,
        });
      }
      if (creating && !value.topicId) {
        context.addIssue({
          code: 'custom',
          path: ['topicId'],
          message: MESSAGES.topicId,
        });
      }
      if (value.type === 'MCQ') {
        const options = value.options.map((option) => option.trim());
        if (!options.every(Boolean) || new Set(options).size !== 4) {
          context.addIssue({
            code: 'custom',
            path: ['options'],
            message: MESSAGES.options,
          });
        }
        if (
          !Number.isInteger(value.correctOption) ||
          value.correctOption < 0 ||
          value.correctOption > 3
        ) {
          context.addIssue({
            code: 'custom',
            path: ['correctOption'],
            message: MESSAGES.correctOption,
          });
        }
        return;
      }
      if (!value.referenceAnswer.trim()) {
        context.addIssue({
          code: 'custom',
          path: ['referenceAnswer'],
          message: MESSAGES.referenceAnswer,
        });
      }
      const rubricValid = value.rubric.every(
        ({ criterion, maxPoints }) =>
          criterion.trim() &&
          Number.isInteger(maxPoints) &&
          maxPoints >= 1 &&
          maxPoints <= 10,
      );
      if (!rubricValid) {
        context.addIssue({
          code: 'custom',
          path: ['rubric'],
          message: MESSAGES.rubric,
        });
      }
    });
}

export type QuestionForm = z.infer<ReturnType<typeof questionSchema>>;
