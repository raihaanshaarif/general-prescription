import { z } from "zod";

/**
 * Suggested categories; any other text is accepted too. Lab work is not here: paying a lab on
 * Lab Work records it, and it shows on the Expense page as "Lab work".
 */
export const EXPENSE_CATEGORIES = [
  "Rent",
  "Staff salary",
  "Dental materials",
  "Utilities (electricity, water, gas)",
  "Internet and phone",
  "Equipment",
  "Maintenance and repair",
  "Medicines",
  "Marketing",
  "Transport",
  "Tea and refreshments",
  "Other",
];

export const EXPENSE_METHODS = ["Cash", "Card", "MobileBanking", "Bank", "Check"];

export const expenseSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date"),
  category: z.string().trim().min(1, "Pick a category").max(100),
  description: z.string().trim().min(1, "Describe the expense").max(300),
  amount: z.coerce.number().positive("Amount must be more than zero").max(100_000_000),
  paymentMethod: z.enum(EXPENSE_METHODS as [string, ...string[]]).default("Cash"),
  paidTo: z.string().trim().max(150).optional().nullable(),
  reference: z.string().trim().max(100).optional().nullable(),
  chamberId: z.coerce.number().int().positive().optional().nullable(),
});
