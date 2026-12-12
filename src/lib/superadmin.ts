import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { passwordProblem } from "@/lib/password-policy";
import { canUse, roleOf, type PlatformArea } from "@/lib/platform-roles";

/**
 * The signed-in super admin, or the response to send when the caller is not one, or their role
 * doesn't cover this part (see platform-roles.ts). Without an area: clinics changes (owner, manager).
 */
export async function requireSuperAdmin(area: PlatformArea = "clinicsEdit"): Promise<{ id: number; role: string } | NextResponse> {
  const session = await auth();
  const user = session?.user as { id?: unknown; userType?: string; platformRole?: string | null } | undefined;
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.userType !== "superadmin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!canUse(user.platformRole, area)) return NextResponse.json({ error: "Your role doesn't include this" }, { status: 403 });
  return { id: Number(user.id), role: roleOf(user.platformRole) };
}

/**
 * The super admin behind this request, even while they work inside a clinic for support (when the
 * session shows the clinic's Support login). For the support routes, which must work either way.
 */
export async function requireRealSuperAdmin(): Promise<{ id: number; supportSessionId: number | null } | NextResponse> {
  const session = await auth();
  const user = session?.user as { id?: unknown; userType?: string; support?: { realUserId: number; sessionId: number } } | undefined;
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (user.support) return { id: user.support.realUserId, supportSessionId: user.support.sessionId };
  if (user.userType !== "superadmin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!canUse((user as { platformRole?: string | null }).platformRole, "support")) return NextResponse.json({ error: "Your role doesn't include this" }, { status: 403 });
  return { id: Number(user.id), supportSessionId: null };
}

export const PLANS = ["trial", "basic", "professional", "enterprise", "lifetime"] as const;

const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2027-12-31")
  .refine((d) => !Number.isNaN(new Date(`${d}T00:00:00`).getTime()), "Not a real date");
const limit = z.number().int().min(1, "A limit must be at least 1, or empty for no limit").max(1_000_000).nullable();

/** Expiry dates are whole days: a clinic can work until the end of its last day (app time zone). */
export const endOfDay = (d: string) => new Date(`${d}T23:59:59`);
export const startOfDay = (d: string) => new Date(`${d}T00:00:00`);

export const loginSchema = z
  .object({
    username: z.string().trim().regex(/^[A-Za-z0-9._-]{3,50}$/, "Username: 3-50 letters, digits, dots, dashes or underscores"),
    firstName: z.string().trim().min(1, "First name is required").max(100),
    lastName: z.string().trim().min(1, "Last name is required").max(100),
    password: z.string(),
    email: z.string().trim().email("Not a valid email").max(200).optional().or(z.literal("")),
    phone: z.string().trim().max(30).optional(),
    // A clinic admin is usually the dentist who owns the clinic, so they also see patients
    practicesAsDoctor: z.boolean().default(true),
  })
  .superRefine((v, ctx) => {
    const problem = passwordProblem(v.password, v.username);
    if (problem) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["password"], message: problem });
  });

export const createClinicSchema = z.object({
  clinicName: z.string().trim().min(2, "Clinic name is required").max(200),
  /** A package puts the clinic on its terms; without one, the plan and limits below are used */
  packageId: z.number().int().positive().nullable().optional(),
  plan: z.string().trim().min(1).max(100).default("trial"),
  startDate: dateOnly.optional(),
  expiryDate: dateOnly.nullable().optional(),
  maxChambers: limit.optional(),
  maxUsers: limit.optional(),
  maxPatients: limit.optional(),
  admin: loginSchema,
});

export const updateClinicSchema = z
  .object({
    clinicName: z.string().trim().min(2, "Clinic name is required").max(200),
    plan: z.string().trim().min(1).max(100),
    startDate: dateOnly,
    expiryDate: dateOnly.nullable(),
    maxChambers: limit,
    maxUsers: limit,
    maxPatients: limit,
    allFeatures: z.boolean(),
    features: z.array(z.string().max(40)).max(20),
    isActive: z.boolean(),
    disabledMessage: z.string().trim().max(1000).nullable(),
  })
  .partial();

/** A route's numeric id, or null when it is not one. */
export function idParam(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}
