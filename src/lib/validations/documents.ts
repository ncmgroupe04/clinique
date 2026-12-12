import * as z from "zod";

export const documentCodeSchema = z
  .string()
  .trim()
  .regex(/^[A-Z]{3,4}-[0-9]{2}$/, "Code document invalide");

export const documentLayoutSchema = z.object({
  marginMm: z.number().min(8).max(20),
  fontScale: z.number().min(0.85).max(1.2),
  lineSpacingMm: z.number().min(6).max(12),
  showLogo: z.boolean(),
  showPatientBox: z.boolean(),
  duplicate: z.boolean(),
  hiddenBlocks: z.array(z.number().int().min(0).max(199)).max(50),
});

export const documentValuesSchema = z
  .record(
    z.string().min(1).max(80),
    z.union([z.string().max(5000), z.array(z.string().max(200)).max(50)]),
  )
  .refine((values) => Object.keys(values).length <= 200, { message: "Trop de champs." })
  .refine((values) => JSON.stringify(values).length <= 100_000, { message: "Contenu trop volumineux." });

export const recordDocumentGenerationSchema = z.object({
  code: documentCodeSchema,
  patientId: z.string().uuid().nullable().optional(),
  payload: documentValuesSchema,
});

export const documentPermissionsSchema = z
  .array(
    z.object({
      code: documentCodeSchema,
      role: z.enum(["docteur", "cashier"]),
      allowed: z.boolean(),
    }),
  )
  .max(500);

export type RecordDocumentGenerationInput = z.infer<typeof recordDocumentGenerationSchema>;

export type DocumentActionState = {
  success?: boolean;
  message?: string;
  number?: number;
};
