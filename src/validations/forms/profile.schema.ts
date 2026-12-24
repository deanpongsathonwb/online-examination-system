import { z } from 'zod';
import { UI } from '../../constants';
import { evaluatePasswordStrength } from '../../utils/passwordPolicy';
import { normalizePhone } from '../../utils/normalizers';
import { thaiPhoneRegex } from './auth.schema';

export const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(1, UI.validation.required),
  email: z.string().trim().email(UI.validation.invalidEmail),
  phone: z
    .string()
    .transform((val) => normalizePhone(val))
    .refine((val) => thaiPhoneRegex.test(val), UI.validation.invalidPhone),
  avatarId: z.string().min(1, UI.validation.required),
});

export type ProfileUpdateValues = z.infer<typeof profileUpdateSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, UI.validation.required),
    newPassword: z
      .string()
      .refine((val) => evaluatePasswordStrength(val).valid, UI.validation.passwordMin),
    confirmPassword: z.string().min(1, UI.validation.required),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: UI.validation.passwordMismatch,
    path: ['confirmPassword'],
  });

export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;
