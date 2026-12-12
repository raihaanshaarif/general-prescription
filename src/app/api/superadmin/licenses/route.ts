import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { rawPrisma } from "@/lib/db";
import { describeLicense, graceDays } from "@/lib/license-check";
import { applyPackage, clinicUsage } from "@/lib/packages";
import { clinicBalances } from "@/lib/platform-billing";
import { validateBody } from "@/lib/validations";
import { createClinicSchema, endOfDay, requireSuperAdmin, startOfDay } from "@/lib/superadmin";

// The super admin works across clinics on purpose, so these routes use the unguarded client.

/** Every clinic, with its stage, package and how much of its limits it uses. */
export async function GET() {
  const caller = await requireSuperAdmin("clinics");
  if (caller instanceof NextResponse) return caller;

  const [licenses, usage, grace, balances] = await Promise.all([
    rawPrisma.license.findMany({ orderBy: { id: "asc" } }),
    clinicUsage(),
    graceDays(),
    clinicBalances(),
  ]);

  return NextResponse.json(
    licenses.map((l) => {
      const state = describeLicense(l, grace);
      const u = usage.get(l.id) ?? { users: 0, chambers: 0, patients: 0 };
      return {
        ...l,
        status: state.stage,
        daysRemaining: state.daysRemaining,
        chambers: u.chambers,
        patients: u.patients,
        activeUsers: u.users,
        owed: balances.get(l.id)?.due ?? 0,
        overdue: balances.get(l.id)?.overdue ?? 0,
      };
    })
  );
}

/**
 * A new clinic: its license, its settings and its owner's admin login, all or nothing.
 * The owner must replace the temporary password at first sign-in.
 */
export async function POST(req: NextRequest) {
  const caller = await requireSuperAdmin("clinicsEdit");
  if (caller instanceof NextResponse) return caller;

  const parsed = validateBody(createClinicSchema, await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const d = parsed.data;

  // Usernames are unique across every clinic
  if (await rawPrisma.user.findUnique({ where: { username: d.admin.username } })) {
    return NextResponse.json({ error: `The username ${d.admin.username} is taken` }, { status: 409 });
  }

  const password = await bcrypt.hash(d.admin.password, 10);
  const created = await rawPrisma.$transaction(async (tx) => {
    const license = await tx.license.create({
      data: {
        clinicName: d.clinicName,
        plan: d.plan,
        startDate: d.startDate ? startOfDay(d.startDate) : new Date(),
        expiryDate: d.expiryDate ? endOfDay(d.expiryDate) : null,
        maxChambers: d.maxChambers ?? null,
        maxUsers: d.maxUsers ?? null,
        maxPatients: d.maxPatients ?? null,
      },
    });
    await tx.settings.create({ data: { licenseId: license.id, companyName: d.clinicName } });
    const admin = await tx.user.create({
      data: {
        licenseId: license.id,
        username: d.admin.username,
        password,
        firstName: d.admin.firstName,
        lastName: d.admin.lastName,
        email: d.admin.email || null,
        phone: d.admin.phone || null,
        userType: "admin",
        practicesAsDoctor: d.admin.practicesAsDoctor,
        status: "active",
        // The password the super admin gives works as it is; the owner may change it from their menu
        mustChangePassword: false,
      },
      select: { id: true, username: true },
    });
    return { license, admin };
  });

  // On a package: its terms and dates, starting today, recorded as the clinic's first subscription
  if (d.packageId) {
    const { license } = await applyPackage(created.license.id, { packageId: d.packageId, start: "now" }, caller.id || null);
    return NextResponse.json({ ...created, license }, { status: 201 });
  }
  await rawPrisma.subscription.create({
    data: {
      licenseId: created.license.id,
      packageName: created.license.plan,
      startDate: created.license.startDate,
      endDate: created.license.expiryDate,
      maxChambers: created.license.maxChambers,
      maxUsers: created.license.maxUsers,
      maxPatients: created.license.maxPatients,
      kind: "new",
      note: "Custom terms",
      createdBy: caller.id || null,
    },
  });
  return NextResponse.json(created, { status: 201 });
}
