import * as z from "zod";
import { strongPasswordSchema } from "@/lib/validations/password";

export const createUserSchema = z.object({
  email: z.string().email("Adresse e-mail invalide.").trim(),
  // Mêmes règles que Supabase Auth : sinon la création échoue avec
  // « weak_password » et l'administrateur ne comprend pas pourquoi.
  password: strongPasswordSchema,
  full_name: z.string().min(2, "Nom et prénom requis.").trim(),
  role: z.enum(["cashier", "structure_admin", "docteur"]),
});

export const updateUserSchema = z.object({
  user_id: z.string().uuid(),
  full_name: z.string().min(2, "Nom et prénom requis.").trim(),
  email: z.string().email("Adresse e-mail invalide.").trim(),
});

export const resetPasswordSchema = z.object({
  user_id: z.string().uuid(),
  password: strongPasswordSchema,
});

export type UserState =
  | { errors?: Record<string, string[]>; message?: string; success?: boolean }
  | undefined;