import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { actsAsDoctor, auditView, canWriteClinical, isClinicManager, patientScope } from "@/lib/access";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { hideAmountsCookie } from "@/lib/hide-amounts";
import { getActiveChamberId } from "@/lib/active-chamber";
import { DashboardClient, type DashboardData } from "./dashboard-client";
import { getBranchComparison } from "@/lib/branch-comparison";

/** Matches the "Low stock" rule on the stock list page. */
const LOW_STOCK_AT = 5;
const TREND_DAYS = 14;
/** Bills in these states no longer count as money owed. */
import { CLOSED_BILL_STATUSES } from "@/lib/patient-dues";

const startOfDay = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};
const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
/** Local calendar day key, so payments bucket by the clinic's day rather than UTC. */
const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** "RootCanal" → "Root canal" */
const readableTreatment = (t: string) => {
  const words = t.replace(/[_-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};
const doctorName = (d: { firstName: string; lastName: string }) => `${d.firstName} ${d.lastName}`.trim();

async function getDashboardData(user: Parameters<typeof patientScope>[0], chamberId: number | null): Promise<DashboardData> {
  const showFinance = isClinicManager(user);

  const now = new Date();
  const todayStart = startOfDay(now);
  const tomorrowStart = addDays(todayStart, 1);
  const weekAhead = addDays(todayStart, 8);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  // Same point in last month, so month-to-date compares like with like (clamped for short months).
  const lastMonthDays = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
  const lastMonthSamePoint = new Date(
    lastMonthStart.getFullYear(),
    lastMonthStart.getMonth(),
    Math.min(now.getDate(), lastMonthDays),
    now.getHours(),
    now.getMinutes()
  );
  const trendStart = addDays(todayStart, -(TREND_DAYS - 1));
  // The year view: this month and the 11 before it
  const yearStart = new Date(now.getFullYear(), now.getMonth() - 11, 1);
  const paymentsFrom = yearStart;
  const followUpFrom = addDays(todayStart, -30);

  // Doctors and staff only see appointments for patients they may access.
  const scope = patientScope(user);
  const aptWhere = { ...(chamberId ? { chamberId } : {}), patient: scope };
  const billWhere = chamberId ? { appointment: { chamberId } } : {};
  // Reversed payments were mistakes: they are not income
  const paymentWhere = { reversedAt: null, ...(chamberId ? { bill: { appointment: { chamberId } } } : {}) };

  // The package's features (null: all of them). Panels and links for the rest are left out.
  const features = ((user as { features?: string[] | null }).features ?? null) as string[] | null;
  const inPackage = (key: string) => !features || features.includes(key);

  // Finance and stock queries only run for roles allowed to see them, so staff never receive clinic income.
  const financeOnly = <T,>(q: () => Promise<T>) => (showFinance ? q() : Promise.resolve(null));

  const [
    queue,
    statusCounts,
    pendingTotal,
    upcoming,
    upcomingTotal,
    followUpRx,
    totalPatients,
    newThisMonth,
    newLastMonth,
    payments,
    billedAllTime,
    paidAllTime,
    dueAllTime,
    billedThisMonth,
    procedures,
    duesByPatient,
    patientsOwing,
    lowStock,
    lowStockTotal,
  ] = await Promise.all([
    prisma.appointment.findMany({
      where: { ...aptWhere, datetime: { gte: todayStart, lt: tomorrowStart } },
      select: {
        id: true,
        datetime: true,
        status: true,
        visitType: true,
        serial: true,
        doctorId: true,
        patient: {
          select: {
            id: true,
            patientNo: true,
            name: true,
            phone: true,
            // Earlier visits decide whether today's patient is new or returning.
            _count: { select: { appointments: { where: { datetime: { lt: todayStart } } } } },
          },
        },
        doctor: { select: { firstName: true, lastName: true } },
        // What the visit is for: the billed treatment, else the chief complaint
        bills: { select: { treatmentType: true }, take: 1, orderBy: { id: "asc" } },
        prescription: { select: { chiefComplaints: true } },
      },
      orderBy: { datetime: "asc" },
      take: 60,
    }),
    prisma.appointment.groupBy({
      by: ["status"],
      where: { ...aptWhere, datetime: { gte: todayStart, lt: tomorrowStart } },
      _count: { _all: true },
    }),
    prisma.appointment.count({ where: { ...aptWhere, status: "Pending", datetime: { gte: todayStart } } }),
    prisma.appointment.findMany({
      where: {
        ...aptWhere,
        datetime: { gte: tomorrowStart, lt: weekAhead },
        status: { not: "Cancelled" },
      },
      select: { id: true, datetime: true, status: true, patient: { select: { id: true, patientNo: true, name: true } } },
      orderBy: { datetime: "asc" },
      take: 6,
    }),
    prisma.appointment.count({
      where: { ...aptWhere, datetime: { gte: tomorrowStart, lt: weekAhead }, status: { not: "Cancelled" } },
    }),
    // Recalls: a next visit the doctor asked for in the last 30 days or the coming week.
    prisma.prescription.findMany({
      where: {
        nextVisitDate: { gte: followUpFrom, lt: weekAhead },
        appointment: aptWhere,
      },
      select: {
        nextVisitDate: true,
        appointment: {
          select: {
            id: true,
            datetime: true,
            patient: {
              select: {
                id: true,
                patientNo: true,
                name: true,
                phone: true,
                // The patient's latest visit tells us whether the recall is already booked.
                appointments: {
                  where: { status: { not: "Cancelled" } },
                  select: { datetime: true },
                  orderBy: { datetime: "desc" },
                  take: 1,
                },
              },
            },
          },
        },
      },
      orderBy: { nextVisitDate: "asc" },
      take: 60,
    }),
    prisma.patient.count({ where: scope }),
    prisma.patient.count({ where: { ...scope, createdAt: { gte: monthStart } } }),
    prisma.patient.count({ where: { ...scope, createdAt: { gte: lastMonthStart, lt: lastMonthSamePoint } } }),
    financeOnly(() =>
      prisma.paymentTransaction.findMany({
        where: { ...paymentWhere, paymentDate: { gte: paymentsFrom } },
        select: { amount: true, paymentDate: true, paymentMethod: true },
      })
    ),
    financeOnly(() => prisma.bill.aggregate({ where: billWhere, _sum: { netAmount: true } })),
    financeOnly(() => prisma.paymentTransaction.aggregate({ where: paymentWhere, _sum: { amount: true } })),
    // What bills still owe: payments, discounts and write-offs have all been taken off already
    financeOnly(() => prisma.bill.aggregate({ where: { ...billWhere, billStatus: { notIn: CLOSED_BILL_STATUSES } }, _sum: { dueAmount: true } })),
    financeOnly(() =>
      prisma.bill.aggregate({
        where: { ...billWhere, createdAt: { gte: monthStart } },
        _sum: { netAmount: true, paidAmount: true },
        _count: { _all: true },
      })
    ),
    financeOnly(() =>
      prisma.bill.groupBy({
        by: ["treatmentType"],
        where: { ...billWhere, createdAt: { gte: monthStart } },
        _count: { _all: true },
        _sum: { netAmount: true },
        orderBy: { _count: { treatmentType: "desc" } },
        take: 6,
      })
    ),
    financeOnly(() =>
      prisma.bill.groupBy({
        by: ["patientId"],
        where: { ...billWhere, dueAmount: { gt: 0 }, billStatus: { notIn: CLOSED_BILL_STATUSES } },
        _sum: { dueAmount: true },
        _min: { createdAt: true },
        _count: { _all: true },
        orderBy: { _sum: { dueAmount: "desc" } },
        take: 6,
      })
    ),
    financeOnly(() =>
      prisma.bill.groupBy({
        by: ["patientId"],
        where: { ...billWhere, dueAmount: { gt: 0 }, billStatus: { notIn: CLOSED_BILL_STATUSES } },
      })
    ),
    financeOnly(() =>
      prisma.inventoryItem.findMany({
        where: { ...(chamberId ? { chamberId } : {}), quantity: { lte: LOW_STOCK_AT } },
        select: { id: true, name: true, quantity: true, unit: true },
        orderBy: [{ quantity: "asc" }, { name: "asc" }],
        take: 6,
      })
    ),
    financeOnly(() =>
      prisma.inventoryItem.count({
        where: { ...(chamberId ? { chamberId } : {}), quantity: { lte: LOW_STOCK_AT } },
      })
    ),
  ]);

  // ─── Today's queue ───
  const count = (s: string) => statusCounts.find((c) => c.status === s)?._count._all ?? 0;
  const todayTotal = statusCounts.reduce((n, c) => n + c._count._all, 0);
  const queueRows = queue.map((a) => ({
    id: a.id,
    patientId: a.patient.id,
    patientNo: a.patient.patientNo,
    patientName: a.patient.name,
    patientPhone: a.patient.phone || "",
    doctorName: doctorName(a.doctor),
    datetime: a.datetime.toISOString(),
    status: a.status,
    isNew: a.patient._count.appointments === 0,
    visitType: a.visitType,
    serial: a.serial,
    doctorId: a.doctorId,
    procedure: a.bills[0]?.treatmentType ? readableTreatment(a.bills[0].treatmentType) : a.prescription?.chiefComplaints[0] ?? "",
  }));
  const waitingStatuses = ["Pending", "Confirmed"];
  // A doctor's "next patient" is one of their own, never a colleague's in the same chamber
  const myIds = [user.id, user.doctorId].map(Number).filter(Number.isInteger);
  const focusRows = actsAsDoctor(user as Parameters<typeof actsAsDoctor>[0]) ? queueRows.filter((a) => myIds.includes(a.doctorId)) : queueRows;
  const nextPatient = focusRows.find((a) => waitingStatuses.includes(a.status)) ?? null;
  const inChair = focusRows.find((a) => a.status === "InProgress") ?? null;
  const activeToday = queueRows.filter((a) => a.status !== "Cancelled");

  // ─── The patient in the chair (or next up): alerts, vitals and what they owe ───
  const focusRow = inChair ?? nextPatient;
  let focus: DashboardData["focus"] = null;
  if (focusRow) {
    const [apt, owed] = await Promise.all([
      prisma.appointment.findUnique({
        where: { id: focusRow.id },
        select: {
          patient: { select: { gender: true, age: true, dob: true } },
          prescription: { select: { systemicAlerts: true, vitals: true } },
        },
      }),
      financeOnly(() =>
        prisma.bill.aggregate({
          where: { patientId: focusRow.patientId, billStatus: { notIn: CLOSED_BILL_STATUSES } },
          _sum: { netAmount: true, paidAmount: true, dueAmount: true },
        })
      ),
    ]);
    const p = apt?.patient;
    const age = p?.dob ? Math.floor((now.getTime() - p.dob.getTime()) / (365.25 * 86_400_000)) : p?.age ?? null;
    const vitals = (apt?.prescription?.vitals ?? {}) as { bp?: string };
    focus = {
      gender: p?.gender ?? "",
      age,
      alerts: apt?.prescription?.systemicAlerts ?? [],
      bp: typeof vitals.bp === "string" ? vitals.bp : "",
      plan: owed
        ? {
            total: Number(owed._sum.netAmount ?? 0),
            paid: Number(owed._sum.paidAmount ?? 0),
            due: Number(owed._sum.dueAmount ?? 0),
            // Discounts, waivers and write-offs: billed - paid - due
            adjusted: Math.max(0, Math.round((Number(owed._sum.netAmount ?? 0) - Number(owed._sum.paidAmount ?? 0) - Number(owed._sum.dueAmount ?? 0)) * 100) / 100),
          }
        : null,
    };
  }

  // ─── Follow-ups ───
  // Keep one row per patient (their latest recall) and treat it as booked once they have a visit after the prescribing one.
  const seen = new Set<number>();
  const followUps = followUpRx
    .slice()
    .reverse()
    .filter((rx) => {
      const id = rx.appointment.patient.id;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .map((rx) => {
      const latest = rx.appointment.patient.appointments[0]?.datetime;
      const due = rx.nextVisitDate as Date;
      return {
        appointmentId: rx.appointment.id,
        patientId: rx.appointment.patient.id,
        patientNo: rx.appointment.patient.patientNo,
        patientName: rx.appointment.patient.name,
        patientPhone: rx.appointment.patient.phone || "",
        dueDate: due.toISOString(),
        overdue: due < todayStart,
        booked: !!latest && latest > rx.appointment.datetime,
      };
    })
    .filter((f) => !f.booked)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  // ─── Finance (managers only) ───
  let finance: DashboardData["finance"] = null;
  if (showFinance && payments) {
    const sum = (rows: { amount: number }[]) => rows.reduce((n, r) => n + r.amount, 0);
    const between = (from: Date, to: Date) => payments.filter((p) => p.paymentDate >= from && p.paymentDate < to);

    const monthRows = between(monthStart, tomorrowStart);
    const byMethod = (m: string) => sum(monthRows.filter((p) => p.paymentMethod === m));

    const daily = new Map<string, number>();
    for (const p of between(trendStart, tomorrowStart)) {
      const k = dayKey(p.paymentDate);
      daily.set(k, (daily.get(k) ?? 0) + p.amount);
    }
    const trend = Array.from({ length: TREND_DAYS }, (_, i) => {
      const d = addDays(trendStart, i);
      return { date: d.toISOString(), amount: daily.get(dayKey(d)) ?? 0 };
    });
    // Every day of this month so far
    const monthDaily = new Map<string, number>();
    for (const p of monthRows) {
      const k = dayKey(p.paymentDate);
      monthDaily.set(k, (monthDaily.get(k) ?? 0) + p.amount);
    }
    // One total per month for the last 12 months
    const monthly = new Map<string, number>();
    for (const p of payments) {
      const k = `${p.paymentDate.getFullYear()}-${p.paymentDate.getMonth()}`;
      monthly.set(k, (monthly.get(k) ?? 0) + p.amount);
    }
    const yearTrend = Array.from({ length: 12 }, (_, i) => {
      const d = new Date(yearStart.getFullYear(), yearStart.getMonth() + i, 1);
      return { date: d.toISOString(), amount: monthly.get(`${d.getFullYear()}-${d.getMonth()}`) ?? 0 };
    });
    const monthTrend = Array.from({ length: now.getDate() }, (_, i) => {
      const d = addDays(monthStart, i);
      return { date: d.toISOString(), amount: monthDaily.get(dayKey(d)) ?? 0 };
    });

    const totalBilled = Number(billedAllTime?._sum.netAmount ?? 0);
    const totalPaid = Number(paidAllTime?._sum.amount ?? 0);

    const duePatientIds = (duesByPatient ?? []).map((d) => d.patientId);
    const duePatients = duePatientIds.length
      ? await prisma.patient.findMany({
          where: { id: { in: duePatientIds } },
          select: { id: true, name: true, phone: true },
        })
      : [];

    finance = {
      collectedToday: sum(between(todayStart, tomorrowStart)),
      collectedYesterday: sum(between(addDays(todayStart, -1), todayStart)),
      collectedThisMonth: sum(monthRows),
      collectedLastMonthToDate: sum(between(lastMonthStart, lastMonthSamePoint)),
      billedThisMonth: Number(billedThisMonth?._sum.netAmount ?? 0),
      billsThisMonth: billedThisMonth?._count._all ?? 0,
      // Paid so far on the bills made this month (payments for older bills are left out)
      paidOnMonthBills: Number(billedThisMonth?._sum.paidAmount ?? 0),
      methods: { cash: byMethod("Cash"), card: byMethod("Card"), mobile: byMethod("MobileBanking") },
      trend,
      monthTrend,
      yearTrend,
      patientsOwing: patientsOwing?.length ?? 0,
      outstanding: Math.max(0, Number(dueAllTime?._sum.dueAmount ?? 0)),
      totalBilled,
      totalPaid,
      topDues: (duesByPatient ?? []).map((d) => {
        const p = duePatients.find((x) => x.id === d.patientId);
        return {
          patientId: d.patientId,
          patientName: p?.name ?? "Unknown patient",
          patientPhone: p?.phone ?? "",
          due: Number(d._sum.dueAmount ?? 0),
          bills: d._count._all,
          since: d._min.createdAt?.toISOString() ?? null,
        };
      }),
      procedures: (procedures ?? []).map((p) => ({
        name: p.treatmentType ? readableTreatment(p.treatmentType) : "Other",
        count: p._count._all,
        amount: Number(p._sum.netAmount ?? 0),
      })),
      // Stock is part of the Inventory feature: nothing is sent when the package leaves it out
      lowStock: inPackage("inventory") ? lowStock ?? [] : [],
      lowStockTotal: inPackage("inventory") ? lowStockTotal ?? 0 : 0,
    };
  }

  return {
    today: {
      total: todayTotal,
      waiting: count("Pending") + count("Confirmed"),
      inProgress: count("InProgress"),
      completed: count("Completed"),
      cancelled: count("Cancelled"),
      newPatients: activeToday.filter((a) => a.isNew).length,
      returningPatients: activeToday.filter((a) => !a.isNew).length,
    },
    queue: queueRows,
    focus,
    nextPatient,
    inChair,
    pendingConfirmations: pendingTotal,
    upcoming: upcoming.map((a) => ({
      id: a.id,
      patientId: a.patient.id,
    patientNo: a.patient.patientNo,
      patientName: a.patient.name,
      datetime: a.datetime.toISOString(),
      status: a.status,
    })),
    upcomingTotal,
    followUps: followUps.slice(0, 8),
    followUpsTotal: followUps.length,
    followUpsOverdue: followUps.filter((f) => f.overdue).length,
    patients: { total: totalPatients, newThisMonth, newLastMonthToDate: newLastMonth },
    finance,
  };
}

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  await auditView(session.user as any, "view /dashboard");

  const chamberId = await getActiveChamberId();
  const [data, branches] = await Promise.all([
    getDashboardData(session.user, chamberId),
    isClinicManager(session.user as any) ? getBranchComparison(session.user as any) : null,
  ]);

  const firstName = String((session.user as { firstName?: string }).firstName ?? "");
  const features = ((session.user as { features?: string[] | null }).features ?? null) as string[] | null;
  // The user's own choice to blur money figures, read here so they never flash before the blur
  const userId = String((session.user as { id?: string | number }).id ?? "");
  const amountsHidden = (await cookies()).get(hideAmountsCookie(userId))?.value === "1";
  return <DashboardClient data={data} branches={branches} firstName={firstName} features={features} userId={userId} amountsHidden={amountsHidden} canWrite={canWriteClinical(session.user as any)} />;
}
