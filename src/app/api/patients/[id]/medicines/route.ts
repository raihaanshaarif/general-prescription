import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { denyPatientAccess } from "@/lib/access";

const list = z.array(z.string().trim().min(1).max(120)).max(40);
const schema = z.object({ currentMedicines: list.optional(), drugAllergies: list.optional(), pregnancyStatus: z.enum(["pregnant", "breastfeeding"]).nullable().optional() });

/** No repeats, whatever the capitals */
const tidy = (items: string[]) => [...new Map(items.map((s) => [s.toLowerCase(), s])).values()];

/**
 * PATCH {currentMedicines?, drugAllergies?, pregnancyStatus?}: what the patient already takes, is
 * allergic to, and whether she is pregnant or breastfeeding.
 * Kept apart from the main patient form so the prescription screen can save it by itself, and so
 * anyone who may see the patient (doctor, admin or staff taking a history) may record it.
 */
export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const patientId = parseInt(id);
  if (!Number.isInteger(patientId)) return NextResponse.json({ error: "Patient not found" }, { status: 404 });
  const denied = await denyPatientAccess(req, session.user as any, { patientId });
  if (denied) return denied;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Each entry must be 1 to 120 characters, with at most 40 entries; pregnancy status must be pregnant, breastfeeding or empty." }, { status: 400 });
  const { currentMedicines, drugAllergies, pregnancyStatus } = parsed.data;
  const patient = await prisma.patient.update({
    where: { id: patientId },
    data: {
      ...(currentMedicines ? { currentMedicines: tidy(currentMedicines) } : {}),
      ...(drugAllergies ? { drugAllergies: tidy(drugAllergies) } : {}),
      // Dated, because it stops being true: the screen shows when it was recorded
      ...(pregnancyStatus !== undefined ? { pregnancyStatus, pregnancyNotedAt: pregnancyStatus ? new Date() : null } : {}),
    },
    select: { currentMedicines: true, drugAllergies: true, pregnancyStatus: true, pregnancyNotedAt: true },
  });
  return NextResponse.json(patient);
}
