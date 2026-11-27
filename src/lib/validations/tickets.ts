import * as z from "zod";

export const createTicketSchema = z.object({
  patient_name: z.string().min(1, "Nom et prénom requis.").max(200).trim(),
  service_id: z.string().uuid().optional().or(z.literal("")),
  other_label: z.string().max(200).trim().optional().or(z.literal("")),
  advance: z.coerce.number().int().min(0),
  // Anciens champs conservés uniquement pour la compatibilité des formulaires
  // déjà ouverts ; ils sont ignorés par l'action serveur.
  other_price: z.coerce.number().int().min(0).optional(),
  total_override: z.coerce.number().int().min(0).optional(),
  quantity: z.coerce.number().int().min(1).max(100).default(1),
});

export type CreateTicketState =
  | { errors?: Record<string, string[]>; message?: string; ticketId?: string }
  | undefined;