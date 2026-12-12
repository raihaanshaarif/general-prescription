import { parseSearch } from "@/lib/search";
import { NextRequest, NextResponse } from "next/server";
import { licenseLimitProblem } from "@/lib/license-check";
import { nameKey, patientsWithPhone } from "@/lib/patient-duplicates";
import { prisma, currentLicenseId } from "@/lib/db";
import { auth } from "@/lib/auth";
import { patientScope, auditRequest } from "@/lib/access";
import { validateBody, createPatientSchema } from "@/lib/validations";
import { nextPatientNo } from "@/lib/patient-number";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await auditRequest(req, session.user as any);

  // Search-as-you-type picker: ?q= matches name, phone or exact ID; at most `take` rows (default 50, max 200).
  const { searchParams } = new URL(req.url);
  const parsedQuery = parseSearch(searchParams.get("q"));
  const q = parsedQuery.text;
  const take = Math.min(Math.max(1, Number(searchParams.get("take")) || 50), 200);

  const patients = await prisma.patient.findMany({
    where: {
      AND: [
        patientScope(session.user as any),
        q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { phone: { contains: q } },
                ...(parsedQuery.id !== null && parsedQuery.kind !== "appointment" ? [{ patientNo: parsedQuery.id }] : []),
              ],
            }
          : {},
      ],
    },
    select: { id: true, name: true, phone: true },
    orderBy: { createdAt: "desc" },
    take,
  });

  return NextResponse.json(patients);
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = session.user as any;
  const body = await req.json();

  const validation = validateBody(createPatientSchema, body);
  if (!validation.success) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }
  const data = validation.data;
  const overLimit = await licenseLimitProblem("patients");
  if (overLimit) return NextResponse.json({ error: overLimit }, { status: 403 });

  // The same name on the same phone number is the same person entered twice
  const twin = (await patientsWithPhone(data.phone)).find((p) => nameKey(p.name) === nameKey(data.name));
  if (twin) {
    return NextResponse.json(
      { error: `${twin.name} (PIDN-${twin.patientNo}) is already registered with this phone number. Open that patient instead of adding them again.`, duplicate: twin },
      { status: 409 }
    );
  }

  try {
    // The patient and their ledger are made together, with the clinic's next patient number
    const licenseId = await currentLicenseId();
    const patient = await prisma.$transaction(async (tx) => {
      const created = await tx.patient.create({
        data: {
          licenseId,
          patientNo: await nextPatientNo(tx, licenseId),
          name: data.name.trim(),
          phone: data.phone || null,
          email: data.email || null,
          gender: data.gender || null,
          dob: data.dob ? new Date(data.dob) : null,
          age: data.age ?? null,
          bloodGroup: data.bloodGroup || null,
          address: data.address || null,
          occupation: data.occupation || null,
          createdBy: user.id,
        },
      });
      await tx.patientLedger.create({ data: { licenseId, patientId: created.id } });
      return created;
    });

    return NextResponse.json(patient, { status: 201 });
  } catch (err: any) {
    console.error("Failed to create patient:", err);
    return NextResponse.json(
      { error: "Failed to create patient" },
      { status: 500 }
    );
  }
}
