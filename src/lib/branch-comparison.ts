import { prisma } from "./db";
import { labExpenses } from "./lab-accounts";
import { DOCTOR_WHERE, isAdmin, type SessionUser } from "./access";
import { CLOSED_BILL_STATUSES } from "./patient-dues";
import { clinicDayStart, dateKey } from "./clinic-time";

export interface BranchRow {
  id: number;
  name: string;
  ownerId: number | null;
  ownerName: string;
  patientsToday: number;
  collectedToday: number;
  collectedMonth: number;
  expensesMonth: number;
  outstanding: number;
  doctors: { id: number; name: string; patientsMonth: number; collectedMonth: number }[];
}

export interface BranchComparison {
  monthLabel: string;
  canAssign: boolean;
  owners: { id: number; name: string }[];
  branches: BranchRow[];
}

const fullName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`.trim();

/**
 * The branches a person is responsible for, compared side by side: every
 * branch for an admin, the branches they own for a doctor. Null when there is
 * nothing to show (a doctor or staff member who owns no branch).
 */
export async function getBranchComparison(user: SessionUser): Promise<BranchComparison | null> {
  const admin = isAdmin(user);
  const chambers = await prisma.chamber.findMany({
    where: admin ? {} : { ownerId: Number(user.id) },
    select: { id: true, name: true, ownerId: true, owner: { select: { firstName: true, lastName: true } } },
    orderBy: [{ isDefault: "desc" }, { name: "asc" }],
  });
  if (chambers.length === 0) return null;

  const ids = chambers.map((c) => c.id);
  const today = dateKey();
  const todayStart = clinicDayStart(today);
  const tomorrowStart = clinicDayStart(dateKey(new Date(todayStart.getTime() + 36 * 3600 * 1000)));
  const monthStart = clinicDayStart(`${today.slice(0, 8)}01`);

  const [todayAppts, payments, monthAppts, dues, expenses, owners, labPaid] = await Promise.all([
    prisma.appointment.groupBy({
      by: ["chamberId"],
      where: { chamberId: { in: ids }, datetime: { gte: todayStart, lt: tomorrowStart }, status: { not: "Cancelled" } },
      _count: { _all: true },
    }),
    prisma.paymentTransaction.findMany({
      where: { reversedAt: null, paymentDate: { gte: monthStart, lt: tomorrowStart }, bill: { appointment: { chamberId: { in: ids } } } },
      select: { amount: true, paymentDate: true, bill: { select: { appointment: { select: { chamberId: true, doctorId: true } } } } },
    }),
    prisma.appointment.groupBy({
      by: ["chamberId", "doctorId"],
      where: { chamberId: { in: ids }, datetime: { gte: monthStart, lt: tomorrowStart }, status: { not: "Cancelled" } },
      _count: { _all: true },
    }),
    prisma.bill.findMany({
      where: { dueAmount: { gt: 0 }, billStatus: { notIn: CLOSED_BILL_STATUSES }, appointment: { chamberId: { in: ids } } },
      select: { dueAmount: true, appointment: { select: { chamberId: true } } },
    }),
    prisma.expense.groupBy({
      by: ["chamberId"],
      where: { chamberId: { in: ids }, date: { gte: monthStart, lt: tomorrowStart } },
      _sum: { amount: true },
    }),
    admin
      ? prisma.user.findMany({ where: { ...DOCTOR_WHERE, status: "active" }, select: { id: true, firstName: true, lastName: true }, orderBy: { firstName: "asc" } })
      : [],
    // Money paid to labs this month, by the chamber of the work it paid for
    labExpenses({ gte: monthStart, lt: tomorrowStart }, null),
  ]);

  const doctorIds = Array.from(new Set(monthAppts.map((a) => a.doctorId).concat(payments.map((p) => p.bill.appointment?.doctorId ?? 0))));
  const doctors = await prisma.user.findMany({ where: { id: { in: doctorIds } }, select: { id: true, firstName: true, lastName: true } });
  const doctorName = new Map(doctors.map((d) => [d.id, fullName(d)]));

  const branches: BranchRow[] = chambers.map((c) => {
    const mine = payments.filter((p) => p.bill.appointment?.chamberId === c.id);
    const perDoctor = new Map<number, { patientsMonth: number; collectedMonth: number }>();
    for (const a of monthAppts.filter((a) => a.chamberId === c.id)) {
      perDoctor.set(a.doctorId, { patientsMonth: a._count._all, collectedMonth: 0 });
    }
    for (const p of mine) {
      const d = p.bill.appointment?.doctorId;
      if (!d) continue;
      const g = perDoctor.get(d) ?? { patientsMonth: 0, collectedMonth: 0 };
      g.collectedMonth += Number(p.amount);
      perDoctor.set(d, g);
    }
    return {
      id: c.id,
      name: c.name,
      ownerId: c.ownerId,
      ownerName: c.owner ? fullName(c.owner) : "",
      patientsToday: todayAppts.find((t) => t.chamberId === c.id)?._count._all ?? 0,
      collectedToday: mine.filter((p) => p.paymentDate >= todayStart).reduce((s, p) => s + Number(p.amount), 0),
      collectedMonth: mine.reduce((s, p) => s + Number(p.amount), 0),
      expensesMonth:
        Number(expenses.find((e) => e.chamberId === c.id)?._sum.amount ?? 0) +
        labPaid.filter((r) => r.chamberId === c.id).reduce((s, r) => s + r.amount, 0),
      outstanding: dues.filter((b) => b.appointment?.chamberId === c.id).reduce((s, b) => s + Number(b.dueAmount), 0),
      doctors: Array.from(perDoctor.entries())
        .map(([id, g]) => ({ id, name: doctorName.get(id) ?? `Doctor #${id}`, ...g }))
        .sort((a, b) => b.collectedMonth - a.collectedMonth),
    };
  });

  return {
    monthLabel: new Date(`${today}T12:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" }),
    canAssign: admin,
    owners: owners.map((o) => ({ id: o.id, name: fullName(o) })),
    branches,
  };
}
