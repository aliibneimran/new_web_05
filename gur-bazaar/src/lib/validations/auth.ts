import { z } from "zod";
import { isValidBDPhone, normalizeBDPhone } from "@/lib/format";

/**
 * Auth validation schemas (Zod) — Bangla-first error messages.
 */

export const emailSchema = z
  .string({ required_error: "ইমেইল দিন" })
  .trim()
  .min(1, "ইমেইল দিন")
  .email("সঠিক ইমেইল ঠিকানা দিন")
  .transform((v) => v.toLowerCase());

export const passwordSchema = z
  .string({ required_error: "পাসওয়ার্ড দিন" })
  .min(8, "পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে")
  .max(72, "পাসওয়ার্ড সর্বোচ্চ ৭২ অক্ষরের হতে পারে");

export const customerLoginSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export const customerRegisterSchema = z
  .object({
    name: z
      .string({ required_error: "নাম দিন" })
      .trim()
      .min(2, "নাম কমপক্ষে ২ অক্ষরের হতে হবে")
      .max(80, "নাম খুব বড়"),
    phone: z
      .string({ required_error: "মোবাইল নম্বর দিন" })
      .trim()
      .refine((v) => isValidBDPhone(v), "সঠিক মোবাইল নম্বর দিন (যেমন: 01712345678)")
      .transform((v) => normalizeBDPhone(v) ?? v),
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "দুটি পাসওয়ার্ড মিলছে না",
    path: ["confirmPassword"],
  });

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const adminLoginSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export type CustomerLoginInput = z.infer<typeof customerLoginSchema>;
export type CustomerRegisterInput = z.infer<typeof customerRegisterSchema>;
export type AdminLoginInput = z.infer<typeof adminLoginSchema>;
