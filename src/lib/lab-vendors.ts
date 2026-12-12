import { z } from "zod";

export const labVendorSchema = z.object({
  name: z.string().trim().min(1, "Enter the lab's name").max(120),
  contactPerson: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  isActive: z.boolean().default(true),
});

export const labPricesSchema = z.object({
  prices: z
    .array(z.object({ work: z.string().trim().min(1, "Name the work").max(120), price: z.coerce.number().min(0).max(10_000_000) }))
    .max(200)
    .refine((rows) => new Set(rows.map((r) => r.work.toLowerCase())).size === rows.length, "Each kind of work once"),
});

export const labPaymentSchema = z.object({
  vendorId: z.coerce.number().int().positive("Pick the lab"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date"),
  amount: z.coerce.number().positive("Amount must be more than zero").max(100_000_000),
  method: z.enum(["Cash", "MobileBanking", "Bank", "Card", "Check"]).default("Cash"),
  reference: z.string().trim().max(100).optional().nullable(),
  note: z.string().trim().max(300).optional().nullable(),
  chamberId: z.coerce.number().int().positive().optional().nullable(),
  /** Cases to pay first, in order; the rest goes to the oldest unpaid cases */
  caseIds: z.array(z.coerce.number().int().positive()).max(500).optional(),
});

export const reverseSchema = z.object({ reason: z.string().trim().min(3, "Say why it is reversed").max(300) });
