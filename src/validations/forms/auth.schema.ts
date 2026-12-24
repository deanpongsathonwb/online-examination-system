import { z } from 'zod';
import { UI } from '../../constants';
import { evaluatePasswordStrength } from '../../utils/passwordPolicy';
import { normalizePhone } from '../../utils/normalizers';

export const thaiPhoneRegex = /^0\d{8,9}$/;
export const usernameRegex = /^[a-zA-Z0-9_]+$/;

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, UI.validation.required),
  password: z.string().min(1, UI.validation.required),
  rememberMe: z.boolean().default(false),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(1, UI.validation.required),
    username: z
      .string()
      .trim()
      .min(3, UI.validation.usernameMin)
      .regex(usernameRegex, UI.validation.usernameFormat),
    email: z.string().trim().email(UI.validation.invalidEmail),
    phone: z
      .string()
      .transform((val) => normalizePhone(val))
      .refine((val) => thaiPhoneRegex.test(val), UI.validation.invalidPhone),
    password: z
      .string()
      .refine((val) => evaluatePasswordStrength(val).valid, UI.validation.passwordMin),
    confirmPassword: z.string().min(1, UI.validation.required),
    acceptedPrivacy: z.boolean().refine((val) => val === true, UI.pdpa.consentRequired),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: UI.validation.passwordMismatch,
    path: ['confirmPassword'],
  });

export type RegisterFormValues = z.infer<typeof registerSchema>;

export const forgotPasswordEmailSchema = z.object({
  email: z.string().trim().email(UI.validation.invalidEmail),
});

export type ForgotPasswordEmailValues = z.infer<typeof forgotPasswordEmailSchema>;

export const resetPasswordSchema = z
  .object({
    newPassword: z
      .string()
      .refine((val) => evaluatePasswordStrength(val).valid, UI.validation.passwordMin),
    confirmPassword: z.string().min(1, UI.validation.required),
    acceptedPrivacy: z.boolean().refine((val) => val === true, UI.pdpa.consentRequired),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: UI.validation.passwordMismatch,
    path: ['confirmPassword'],
  });

export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;
