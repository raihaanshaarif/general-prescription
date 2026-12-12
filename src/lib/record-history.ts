import { Prisma } from "@prisma/client";
import { prisma } from "./db";

/**
 * Change history for prescriptions and bills: what a record looked like before and
 * after a save, and who saved it. The prescription autosaves every few seconds while
 * the doctor types, so saves by the same person within COALESCE_MINUTES are folded
 * into one version that keeps the first "before" and the latest "after".
 */
const COALESCE_MINUTES = 10;
const IGNORED = new Set(["updatedAt", "createdAt"]);

type Entity = "prescription" | "bill";

function snapshot(row: unknown): Prisma.InputJsonValue | null {
  if (!row || typeof row !== "object") return null;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row as Record<string, unknown>)) {
    if (!IGNORED.has(key)) out[key] = value;
  }
  // Round-trip turns Decimal and Date into plain JSON values
  return JSON.parse(JSON.stringify(out));
}

export async function recordVersion(entry: {
  entity: Entity;
  entityId: number;
  patientId?: number | null;
  userId?: unknown;
  before: unknown;
  after: unknown;
}) {
  const before = snapshot(entry.before);
  const after = snapshot(entry.after);
  if (JSON.stringify(before) === JSON.stringify(after)) return;
  const userId = Number(entry.userId);
  const uid = Number.isInteger(userId) ? userId : null;
  const action = before === null ? "create" : after === null ? "delete" : "update";

  const recent = await prisma.recordVersion.findFirst({
    where: {
      entity: entry.entity,
      entityId: entry.entityId,
      userId: uid,
      createdAt: { gte: new Date(Date.now() - COALESCE_MINUTES * 60_000) },
    },
    orderBy: { createdAt: "desc" },
  });
  if (recent && action !== "delete") {
    await prisma.recordVersion.update({
      where: { id: recent.id },
      data: { after: after ?? Prisma.JsonNull, createdAt: new Date() },
    });
    return;
  }
  await prisma.recordVersion.create({
    data: {
      entity: entry.entity,
      entityId: entry.entityId,
      patientId: entry.patientId ?? null,
      userId: uid,
      action,
      before: before ?? Prisma.JsonNull,
      after: after ?? Prisma.JsonNull,
    },
  });
}

/** Records every bill of an appointment that a save created, changed or removed. */
export async function recordBillChanges(
  beforeBills: { id: number }[],
  afterBills: { id: number }[],
  meta: { patientId: number; userId: unknown }
) {
  const ids = new Set([...beforeBills, ...afterBills].map((b) => b.id));
  for (const id of ids) {
    await recordVersion({
      entity: "bill",
      entityId: id,
      patientId: meta.patientId,
      userId: meta.userId,
      before: beforeBills.find((b) => b.id === id) ?? null,
      after: afterBills.find((b) => b.id === id) ?? null,
    });
  }
}

/** A failure to write history must never lose the save itself. */
export async function safely(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (err) {
    console.error("Could not record change history:", err);
  }
}
