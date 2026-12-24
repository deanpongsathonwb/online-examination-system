import { z } from 'zod';
import { UI } from '../../constants';

export const examBuilderBasicSchema = z.object({
  title: z.string().trim().min(1, UI.validation.required),
  description: z.string().trim().min(1, UI.validation.required),
  courseId: z.string().min(1, UI.validation.required),
  instructions: z.string().trim().min(1, UI.validation.required),
});

export const examBuilderSettingsSchema = z
  .object({
    durationMinutes: z.coerce.number().min(1, UI.validation.minNumber),
    passingPercentage: z.coerce.number().min(1, UI.validation.minNumber).max(100),
    maxAttempts: z.coerce.number().min(1, UI.validation.minNumber),
    startAt: z.string().min(1, UI.validation.required),
    endAt: z.string().min(1, UI.validation.required),
    showAnswerKey: z.boolean(),
    shuffleQuestions: z.boolean(),
  })
  .refine((data) => new Date(data.endAt).getTime() > new Date(data.startAt).getTime(), {
    message: UI.validation.invalidDateRange,
    path: ['endAt'],
  });

export const questionFormSchema = z.object({
  courseId: z.string().min(1, UI.validation.required),
  categoryId: z.string().min(1, UI.validation.required),
  type: z.enum([
    'multiple_choice',
    'multiple_select',
    'true_false',
    'short_answer',
    'essay',
    'fill_in_blank',
  ]),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  prompt: z.string().trim().min(1, UI.validation.required),
  points: z.coerce.number().min(1, UI.validation.minNumber),
  explanation: z.string().trim(),
  imageId: z.string().nullable(),
});

export type QuestionFormValues = z.infer<typeof questionFormSchema>;
