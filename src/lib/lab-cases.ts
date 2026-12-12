import { z } from "zod";
import { clinicDayStart, dateKey } from "@/lib/clinic-time";

/** Common kinds of lab work; any other text is accepted too. */
export const LAB_WORK_TYPES = [
  "PFM crown",
  "Zirconia crown",
  "E-max crown",
  "Metal crown",
  "Bridge",
  "Complete denture",
  "Partial denture (acrylic)",
  "Cast partial denture",
  "Veneer",
  "Inlay / onlay",
  "Post and core",
  "Night guard",
  "Retainer",
  "Clear aligner",
  "Implant crown",
  "Other",
];

export const LAB_STATUS = {
  sent: { label: "At the lab", badge: "badge badge-warning" },
  trial: { label: "Back for trial", badge: "badge badge-info" },
  received: { label: "Received", badge: "badge badge-info" },
  fitted: { label: "Fitted", badge: "badge badge-completed" },
  cancelled: { label: "Cancelled", badge: "badge badge-neutral" },
} as const;
export type LabStatus = keyof typeof LAB_STATUS;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");
const optionalDay = z.union([day, z.literal("")]).optional().nullable();

export const labCaseSchema = z.object({
  patientId: z.coerce.number().int().positive("Pick the patient"),
  doctorId: z.coerce.number().int().positive("Pick the doctor"),
  appointmentId: z.coerce.number().int().positive().optional().nullable(),
  vendorId: z.coerce.number().int().positive("Pick the lab"),
  work: z.string().trim().min(1, "Enter the work").max(120),
  teeth: z.string().trim().max(120).default(""),
  shade: z.string().trim().max(40).optional().nullable(),
  instructions: z.string().trim().max(1000).optional().nullable(),
  cost: z.coerce.number().min(0).max(10_000_000).default(0),
  sentDate: day,
  dueDate: optionalDay,
});
export type LabCaseInput = z.infer<typeof labCaseSchema>;

const money = z.coerce.number().min(0).max(10_000_000);
const methodSchema = z.enum(["Cash", "MobileBanking", "Bank", "Card", "Check"]).default("Cash");

/** Money paid to the lab along with a step (when sending or receiving work). Zero or absent: nothing paid. */
export const payNowSchema = z
  .object({ amount: money, method: methodSchema, reference: z.string().trim().max(100).optional().nullable() })
  .optional()
  .nullable();

export const labCaseCreateSchema = labCaseSchema.extend({ payNow: payNowSchema });

export const labActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("received"), date: day.optional(), payment: payNowSchema }),
  z.object({ action: z.literal("trial"), date: day.optional(), note: z.string().trim().max(300).optional().nullable() }),
  z.object({ action: z.literal("resend"), dueDate: optionalDay, note: z.string().trim().max(300).optional().nullable() }),
  z.object({ action: z.literal("fitted"), date: day.optional() }),
  z.object({
    action: z.literal("remake"),
    reason: z.string().trim().min(1, "Say why it goes back").max(300),
    dueDate: optionalDay,
    /** What the lab charges for the remake; zero when it is the lab's fault */
    charge: money.default(0),
  }),
  z.object({ action: z.literal("cancel"), charge: money.default(0), reason: z.string().trim().max(300).optional().nullable() }),
  z.object({ action: z.literal("reopen") }),
]);

/** How each step reads in a case's history. */
export const EVENT_LABEL: Record<string, string> = {
  sent: "Sent to the lab",
  trial: "Back for trial",
  resend: "Sent back to the lab after trial",
  received: "Received from the lab",
  fitted: "Fitted",
  remake: "Sent for a remake",
  cancelled: "Cancelled",
  reopened: "Reopened",
  edited: "Details changed",
  payment: "Paid",
  "payment reversed": "Payment reversed",
  "credit returned": "Payment moved to credit",
};

/** A date-only value stored at noon on that clinic day, so no time zone moves it to another day. */
export const toDay = (value: string) => new Date(clinicDayStart(value).getTime() + 12 * 3600 * 1000);
export const dayOrNull = (value?: string | null) => (value ? toDay(value) : null);

/** Still at the lab after its due date. */
export const isOverdue = (c: { status: string; dueDate: Date | string | null }) =>
  c.status === "sent" && !!c.dueDate && dateKey(new Date(c.dueDate)) < dateKey();
