import { prisma } from "@/lib/db";

const DAY = 86400_000;

/**
 * How each lab performs over the last 12 months: how long work takes to come back, how much
 * comes back late, and how often it has to be remade.
 */
export async function labPerformance(vendorIds?: number[]) {
  const since = new Date(Date.now() - 365 * DAY);
  const cases = await prisma.labCase.findMany({
    where: { sentDate: { gte: since }, status: { not: "cancelled" }, ...(vendorIds && { vendorId: { in: vendorIds } }) },
    select: { vendorId: true, sentDate: true, dueDate: true, receivedDate: true, remakeCount: true },
  });
  const by = new Map<number, { cases: number; back: number; days: number; late: number; remade: number }>();
  for (const c of cases) {
    const s = by.get(c.vendorId) ?? { cases: 0, back: 0, days: 0, late: 0, remade: 0 };
    s.cases++;
    if (c.remakeCount > 0) s.remade++;
    if (c.receivedDate) {
      s.back++;
      s.days += Math.max(0, (c.receivedDate.getTime() - c.sentDate.getTime()) / DAY);
      if (c.dueDate && c.receivedDate > c.dueDate) s.late++;
    }
    by.set(c.vendorId, s);
  }
  return new Map(
    Array.from(by, ([id, s]) => [
      id,
      {
        cases: s.cases,
        avgDays: s.back ? Math.round((s.days / s.back) * 10) / 10 : null,
        latePct: s.back ? Math.round((s.late / s.back) * 100) : null,
        remakePct: s.cases ? Math.round((s.remade / s.cases) * 100) : null,
      },
    ])
  );
}
