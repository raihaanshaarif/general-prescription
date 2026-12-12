import { z } from "zod";
import { passwordProblem } from "./password-policy";

// ==================== PATIENT ====================
export const createPatientSchema = z.object({
  name: z.string().min(1, "Name is required").max(200),
  phone: z.string().max(20).optional().nullable().or(z.literal("")),
  email: z.string().email("Invalid email").optional().nullable().or(z.literal("")),
  gender: z.enum(["Male", "Female", "Other"]).optional().nullable().or(z.literal("")),
  age: z.coerce.number().int().min(0).max(150).optional().nullable(),
  dob: z.string().optional().nullable().or(z.literal("")),
  bloodGroup: z.string().max(5).optional().nullable().or(z.literal("")),
  address: z.string().max(500).optional().nullable().or(z.literal("")),
  occupation: z.string().max(100).optional().nullable().or(z.literal("")),
});

export const updatePatientSchema = createPatientSchema.partial();

// ==================== APPOINTMENT ====================
export const createAppointmentSchema = z.object({
  patientId: z.coerce.number().int().positive("Patient is required"),
  doctorId: z.coerce.number().int().positive("Doctor is required"),
  chamberId: z.coerce.number().int().positive().optional().nullable(),
  datetime: z.string().min(1, "Date/time is required"),
  notes: z.string().max(1000).optional().nullable(),
  department: z.array(z.string()).optional(),
  visitType: z.enum(["new", "follow_up", "report"]).optional(),
  /** Book even though the patient or the doctor's time slot is already taken */
  force: z.boolean().optional(),
});

// ==================== BILLING ====================
export const collectDueSchema = z.object({
  patientId: z.coerce.number().int().positive("Patient is required"),
  amount: z.coerce.number().positive("Amount must be positive"),
  paymentMethod: z.enum(["Cash", "Card", "MobileBanking"]).default("Cash"),
});

// ==================== USER ====================
const strongPassword = z.string().superRefine((value, ctx) => {
  const problem = passwordProblem(value);
  if (problem) ctx.addIssue({ code: "custom", message: problem });
});

export const createUserSchema = z.object({
  username: z.string().min(3, "Username must be at least 3 characters").max(50),
  password: strongPassword,
  firstName: z.string().min(1, "First name is required").max(100),
  lastName: z.string().min(1, "Last name is required").max(100),
  email: z.string().email().optional().nullable().or(z.literal("")),
  phone: z.string().max(20).optional().nullable(),
  userType: z.enum(["admin", "doctor", "staff", "supervisor"]).default("staff"),
  designation: z.string().max(200).optional().nullable(),
  doctorId: z.number().int().positive().optional().nullable(),
  /** Chambers the user works at (doctors and staff). */
  chamberIds: z.array(z.coerce.number().int().positive()).max(100).optional(),
  /** Admin only: this admin also sees patients as a doctor */
  practicesAsDoctor: z.boolean().optional(),
  /** Admin only: the doctor's fee for a new visit, a follow-up and a report showing */
  consultationFee: z.coerce.number().min(0).max(1_000_000).optional(),
  followUpFee: z.coerce.number().min(0).max(1_000_000).optional(),
  reportFee: z.coerce.number().min(0).max(1_000_000).optional(),
});

export const updateUserSchema = z.object({
  firstName: z.string().min(1).max(100).optional(),
  lastName: z.string().min(1).max(100).optional(),
  email: z.string().email().optional().nullable().or(z.literal("")),
  phone: z.string().max(20).optional().nullable(),
  userType: z.enum(["admin", "doctor", "staff", "supervisor"]).optional(),
  designation: z.string().max(200).optional().nullable(),
  status: z.enum(["active", "inactive"]).optional(),
  newPassword: strongPassword.optional().or(z.literal("")),
  doctorId: z.number().int().positive().optional().nullable(),
  /** Chambers the user works at (doctors and staff). */
  chamberIds: z.array(z.coerce.number().int().positive()).max(100).optional(),
  /** Admin only: this admin also sees patients as a doctor */
  practicesAsDoctor: z.boolean().optional(),
  /** Admin only: the doctor's fee for a new visit, a follow-up and a report showing */
  consultationFee: z.coerce.number().min(0).max(1_000_000).optional(),
  followUpFee: z.coerce.number().min(0).max(1_000_000).optional(),
  reportFee: z.coerce.number().min(0).max(1_000_000).optional(),
});

// ==================== INVENTORY ====================
export const createInventoryItemSchema = z.object({
  name: z.string().min(1, "Name is required").max(200),
  categoryId: z.coerce.number().int().positive().optional().nullable(),
  supplierId: z.coerce.number().int().positive().optional().nullable(),
  quantity: z.coerce.number().int().min(0).default(0),
  unit: z.string().max(50).optional().nullable().or(z.literal("")),
  price: z.coerce.number().min(0).default(0),
  description: z.string().max(500).optional().nullable().or(z.literal("")),
});

export const issueStockSchema = z.object({
  itemId: z.coerce.number().int().positive("Item is required"),
  quantity: z.coerce.number().int().positive("Quantity must be positive"),
  reason: z.string().max(500).optional().nullable().or(z.literal("")),
  issuedTo: z.string().max(200).optional().nullable().or(z.literal("")),
});

// ==================== CHAMBER ====================
export const createChamberSchema = z.object({
  name: z.string().min(1, "Name is required").max(200),
  address: z.string().max(500).optional().nullable(),
  phone: z.string().max(20).optional().nullable(),
  printHeaderLeft: z.string().optional().nullable(),
  printHeaderRight: z.string().optional().nullable(),
  printFooter: z.string().optional().nullable(),
  printHeaderDisabled: z.boolean().default(false),
  printHeaderHeight: z.number().int().min(40).max(300).optional().nullable(),
  isDefault: z.boolean().default(false),
});

/** Partial update: only the fields sent are changed (no defaults, so nothing is reset by omission). */
export const updateChamberSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200).optional(),
  address: z.string().max(500).optional().nullable(),
  phone: z.string().max(20).optional().nullable(),
  printHeaderLeft: z.string().max(20_000).optional().nullable(),
  printHeaderRight: z.string().max(20_000).optional().nullable(),
  printFooter: z.string().max(20_000).optional().nullable(),
  printHeaderDisabled: z.boolean().optional(),
  printHeaderHeight: z.number().int().min(40).max(300).optional().nullable(),
  isDefault: z.boolean().optional(),
  /** The doctor or admin who owns this branch */
  ownerId: z.coerce.number().int().positive().optional().nullable(),
});

// ==================== SETTINGS ====================
export const settingsItemSchema = z.object({
  name: z.string().min(1, "Name is required").max(200),
  type: z.string().max(50).optional(),
});

/**
 * Validate request body against a Zod schema.
 * Returns { success: true, data } or { success: false, error }
 */
export function validateBody<T>(schema: z.ZodSchema<T>, body: unknown): 
  { success: true; data: T } | { success: false; error: string } {
  const result = schema.safeParse(body);
  if (!result.success) {
    const firstError = result.error.issues[0];
    return { success: false, error: firstError?.message || "Validation failed" };
  }
  return { success: true, data: result.data };
}
