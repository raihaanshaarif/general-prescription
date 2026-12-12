import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getUserChambers } from "@/lib/active-chamber";
import { ChamberSelectorClient } from "./chamber-selector-client";

export default async function SelectChamberPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const user = session.user as any;
  // The super admin manages licenses and works in no clinic
  if (user.userType === "superadmin") redirect("/superadmin/overview");
  const chambers = await getUserChambers(user.id, user.userType);

  // Admin and superadmin can proceed without chambers (they see all data)
  const canBypass = ["admin", "superadmin"].includes(user.userType);

  // No chambers — non-admin users get blocked
  if (chambers.length === 0 && !canBypass) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-primary-50/30 flex items-center justify-center p-6">
        <div className="bg-white rounded-xl shadow-elevated border border-slate-100 max-w-md p-8 text-center">
          <div className="w-12 h-12 bg-amber-50 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-6 h-6 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h2 className="text-lg font-semibold text-slate-800 mb-2">
            No Chamber Assigned
          </h2>
          <p className="text-sm text-slate-500 mb-4">
            You haven&apos;t been assigned to any chamber yet. Please contact your
            administrator to assign you to a chamber before continuing.
          </p>
          <a
            href="/login"
            className="inline-flex text-sm text-primary-600 hover:text-primary-700"
          >
            ← Back to login
          </a>
        </div>
      </div>
    );
  }

  // A new clinic has no chamber yet: send the admin to create the first one instead of an empty picker
  if (chambers.length === 0) redirect("/dashboard/settings/chambers/add");

  // Auto-select if only 1 chamber
  if (chambers.length === 1) {
    // Will redirect via client component after setting session
    return (
      <ChamberSelectorClient
        userName={user.firstName || "Doctor"}
        chambers={chambers.map((c) => ({
          id: c.id,
          name: c.name,
          address: c.address,
          phone: c.phone,
          isDefault: c.isDefault,
        }))}
        autoSelect={true}
      />
    );
  }

  // Get appointment counts per chamber for today
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);

  const appointmentCounts = await prisma.appointment.groupBy({
    by: ["chamberId"],
    where: {
      chamberId: { in: chambers.map((c) => c.id) },
      datetime: { gte: todayStart, lte: todayEnd },
    },
    _count: true,
  });

  const countsMap = Object.fromEntries(
    appointmentCounts.map((c) => [c.chamberId, c._count])
  );

  return (
    <ChamberSelectorClient
      userName={user.firstName || "Doctor"}
      chambers={chambers.map((c) => ({
        id: c.id,
        name: c.name,
        address: c.address,
        phone: c.phone,
        isDefault: c.isDefault,
        todayAppointments: countsMap[c.id] || 0,
      }))}
    />
  );
}
