import * as z from "zod";
import { DEPENSE_CATEGORIES } from "@/lib/depenses";

export const createDepenseSchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide.")
    .refine((v) => {
      const d = new Date(`${v}T00:00:00Z`);
      return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
    }, "Date invalide.")
    .refine((v) => {
      const time = new Date(`${v}T00:00:00Z`).getTime();
      return time <= Date.now() + 86_400_000 && time >= Date.now() - 730 * 86_400_000;
    }, "Date hors de la période autorisée."),
  libelle: z.string().trim().min(1, "Libellé requis.").max(200),
  categorie: z.enum(DEPENSE_CATEGORIES),
  montant: z.coerce.number().int().min(0, "Montant invalide.").max(100_000_000, "Montant trop élevé."),
  note: z.string().trim().max(500).optional().or(z.literal("")),
});

export const cancelDepenseSchema = z.object({
  id: z.string().uuid("Dépense introuvable."),
  action: z.literal("cancel").optional(),
  reason: z
    .string()
    .trim()
    .min(3, "Motif requis (au moins 3 caractères).")
    .max(200),
});

export const restoreDepenseSchema = z.object({
  id: z.string().uuid("Dépense introuvable."),
  action: z.literal("restore").optional(),
});
