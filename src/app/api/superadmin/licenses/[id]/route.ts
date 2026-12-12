import { NextRequest, NextResponse } from "next/server";
import { rawPrisma } from "@/lib/db";
import { clearLicenseCache, describeLicense, graceDays } from "@/lib/license-check";
import { clinicBalances } from "@/lib/platform-billing";
import { validateBody } from "@/lib/validations";
import { endOfDay, idParam, requireSuperAdmin, startOfDay, updateClinicSchema } from "@/lib/superadmin";

/** One clinic: its license, usage and admin logins. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const caller = await requireSuperAdmin("clinics");
  if (caller instanceof NextResponse) return caller;
  const id = idParam((await params).id);
  if (!id) return NextResponse.json({ error: "Invalid clinic" }, { status: 400 });

  const license = await rawPrisma.license.findUnique({
    where: { id },
    include: { _count: { select: { chambers: true, patients: true } } },
  });
  if (!license) return NextResponse.json({ error: "Clinic not found" }, { status: 404 });
  const [admins, activeUsers, subscriptions, grace, balances] = await Promise.all([
    rawPrisma.user.findMany({
      where: { licenseId: id, userType: "admin", isSupport: false },
      select: { id: true, username: true, firstName: true, lastName: true, status: true, mustChangePassword: true, practicesAsDoctor: true, currentLogin: true },
      orderBy: { id: "asc" },
    }),
    rawPrisma.user.count({ where: { licenseId: id, status: "active", isSupport: false } }),
    rawPrisma.subscription.findMany({ where: { licenseId: id }, orderBy: { id: "desc" } }),
    graceDays(),
    clinicBalances([id]),
  ]);
  const { _count, ...l } = license;
  const state = describeLicense(l, grace);
  return NextResponse.json({
    ...l,
    status: state.stage,
    graceEnds: state.graceEnds,
    subscriptions: subscriptions.map((x) => ({ ...x, price: Number(x.price) })),
    billing: balances.get(id) ?? { invoiced: 0, paid: 0, due: 0, overdue: 0, credit: 0 },
    daysRemaining: state.daysRemaining,
    chambers: _count.chambers,
    patients: _count.patients,
    activeUsers,
    admins,
  });
}

/**
 * Change a clinic's plan, dates, limits or name, or suspend and reactivate it. Takes effect on
 * the clinic's next request. Lowering a limit below what the clinic uses removes nothing; it only
 * stops new chambers or users.
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const caller = await requireSuperAdmin("clinicsEdit");
  if (caller instanceof NextResponse) return caller;
  const id = idParam((await params).id);
  if (!id) return NextResponse.json({ error: "Invalid clinic" }, { status: 400 });

  const parsed = validateBody(updateClinicSchema, await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const d = parsed.data;

  if (!(await rawPrisma.license.findUnique({ where: { id }, select: { id: true } }))) {
    return NextResponse.json({ error: "Clinic not found" }, { status: 404 });
  }
  const updated = await rawPrisma.license.update({
    where: { id },
    data: {
      ...(d.clinicName !== undefined && { clinicName: d.clinicName }),
      ...(d.plan !== undefined && { plan: d.plan }),
      ...(d.startDate !== undefined && { startDate: startOfDay(d.startDate) }),
      ...(d.expiryDate !== undefined && { expiryDate: d.expiryDate ? endOfDay(d.expiryDate) : null }),
      ...(d.maxChambers !== undefined && { maxChambers: d.maxChambers }),
      ...(d.maxUsers !== undefined && { maxUsers: d.maxUsers }),
      ...(d.maxPatients !== undefined && { maxPatients: d.maxPatients }),
      ...(d.allFeatures !== undefined && { allFeatures: d.allFeatures }),
      ...(d.features !== undefined && { features: d.features }),
      ...(d.isActive !== undefined && { isActive: d.isActive }),
      ...(d.disabledMessage !== undefined && { disabledMessage: d.disabledMessage || null }),
    },
  });

  // Suspending or reactivating takes effect on the clinic's next request, not after the cache runs out
  clearLicenseCache(id);
  return NextResponse.json(updated);
}
