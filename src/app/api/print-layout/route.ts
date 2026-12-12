import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin, DOCTOR_WHERE } from "@/lib/access";
import { sanitizeHtml } from "@/lib/sanitize-html";
import { chamberPrintLayout, DEFAULT_HEADER_HEIGHT } from "@/lib/print-layout";
import { isRxLanguage, DEFAULT_RX_LANGUAGE } from "@/lib/rx-language";
import { isSignature } from "@/lib/signature";

type Me = { id?: unknown; userType?: string };

/**
 * Whose layout is being read or changed. A doctor always works on their own;
 * an admin names the doctor. Anyone else has no layout of their own.
 */
function targetDoctorId(me: Me & { practicesAsDoctor?: boolean }, requested: unknown): number | null {
  if (me.userType === "doctor") return Number(me.id);
  if (isAdmin(me)) {
    const id = Number(requested);
    if (Number.isInteger(id) && id > 0) return id;
    // An admin who also sees patients starts on their own layout
    return me.practicesAsDoctor ? Number(me.id) : null;
  }
  return null;
}

function ownLayout(link: {
  printHeaderLeft: string | null;
  printHeaderRight: string | null;
  printFooter: string | null;
  printHeaderDisabled: boolean;
  printHeaderHeight: number | null;
}) {
  return {
    printHeaderLeft: link.printHeaderLeft || "",
    printHeaderRight: link.printHeaderRight || "",
    printFooter: link.printFooter || "",
    printHeaderDisabled: link.printHeaderDisabled,
    printHeaderHeight: link.printHeaderHeight || DEFAULT_HEADER_HEIGHT,
  };
}

/**
 * GET /api/print-layout?doctorId=&chamberId=
 * Lists the doctor's chambers and, for the chosen chamber, the layout their
 * prescriptions print with there: their own if saved, else the chamber's.
 * Admins also get the list of doctors to choose from. Also the doctor's prescription language.
 */
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const me = session.user as Me & { activeChamberId?: unknown };
  const { searchParams } = new URL(req.url);

  const doctors = isAdmin(me)
    ? await prisma.user.findMany({
        where: { ...DOCTOR_WHERE, status: "active" },
        select: { id: true, firstName: true, lastName: true },
        orderBy: { firstName: "asc" },
      })
    : [];

  const doctorId = targetDoctorId(me, searchParams.get("doctorId") ?? doctors[0]?.id);
  if (!doctorId) {
    if (isAdmin(me)) return NextResponse.json({ doctors, doctorId: null, chambers: [], chamberId: null, layout: null, isOwn: false });
    return NextResponse.json({ error: "Only doctors have a print layout" }, { status: 403 });
  }

  const links = await prisma.doctorChamber.findMany({
    where: { doctorId },
    include: { chamber: true },
    orderBy: { chamber: { name: "asc" } },
  });
  const requested = Number(searchParams.get("chamberId") ?? me.activeChamberId);
  const link = links.find((l) => l.chamberId === requested) ?? links[0] ?? null;

  const doctor = await prisma.user.findUnique({ where: { id: doctorId }, select: { rxLanguage: true, signature: true } });
  const rxLanguage = isRxLanguage(doctor?.rxLanguage) ? doctor.rxLanguage : DEFAULT_RX_LANGUAGE;

  let layout = null;
  if (link) {
    const settings = await prisma.settings.findFirst();
    layout = link.printLayoutSet ? ownLayout(link) : chamberPrintLayout(link.chamber, settings);
  }

  return NextResponse.json({
    doctors,
    doctorId,
    chambers: links.map((l) => ({ id: l.chamberId, name: l.chamber.name, hasOwnLayout: l.printLayoutSet })),
    chamberId: link?.chamberId ?? null,
    layout,
    isOwn: link?.printLayoutSet ?? false,
    rxLanguage,
    signature: doctor?.signature ?? null,
  });
}

/**
 * PUT /api/print-layout  { doctorId?, chamberId, ...layout }  saves the doctor's own layout for that chamber.
 * PUT /api/print-layout  { doctorId?, chamberId, useChamberDefault: true }  goes back to the chamber's layout.
 * PUT /api/print-layout  { doctorId?, rxLanguage: "en" | "bn" }  sets the doctor's prescription language.
 * PUT /api/print-layout  { doctorId?, signature: "data:image/png;base64,..." | null }  sets or removes the doctor's signature.
 */
export async function PUT(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const me = session.user as Me;
  const body = await req.json().catch(() => null);

  const doctorId = targetDoctorId(me, body?.doctorId);
  const chamberId = Number(body?.chamberId);
  if (!doctorId) return NextResponse.json({ error: "Only doctors have a print layout" }, { status: 403 });

  // The doctor's prescription language (one for all their chambers)
  if (body?.rxLanguage !== undefined) {
    if (!isRxLanguage(body.rxLanguage)) return NextResponse.json({ error: "Choose English or Bangla" }, { status: 400 });
    // The database client limits this to the clinic's own users
    const { count } = await prisma.user.updateMany({ where: { id: doctorId, ...DOCTOR_WHERE }, data: { rxLanguage: body.rxLanguage } });
    if (count === 0) return NextResponse.json({ error: "Doctor not found" }, { status: 404 });
    return NextResponse.json({ success: true, rxLanguage: body.rxLanguage });
  }
  // The doctor's signature image (one for all their chambers); null removes it
  if (body?.signature !== undefined) {
    if (body.signature !== null && !isSignature(body.signature))
      return NextResponse.json({ error: "Upload a small PNG image of the signature" }, { status: 400 });
    const { count } = await prisma.user.updateMany({ where: { id: doctorId, ...DOCTOR_WHERE }, data: { signature: body.signature } });
    if (count === 0) return NextResponse.json({ error: "Doctor not found" }, { status: 404 });
    return NextResponse.json({ success: true });
  }
  if (!Number.isInteger(chamberId)) return NextResponse.json({ error: "Choose a chamber" }, { status: 400 });

  const link = await prisma.doctorChamber.findUnique({ where: { doctorId_chamberId: { doctorId, chamberId } } });
  if (!link) return NextResponse.json({ error: "This doctor is not assigned to that chamber" }, { status: 404 });

  if (body.useChamberDefault === true) {
    await prisma.doctorChamber.update({
      where: { id: link.id },
      data: {
        printLayoutSet: false,
        printHeaderLeft: null,
        printHeaderRight: null,
        printFooter: null,
        printHeaderDisabled: false,
        printHeaderHeight: null,
      },
    });
    return NextResponse.json({ success: true, isOwn: false });
  }

  const height = Number(body.printHeaderHeight);
  await prisma.doctorChamber.update({
    where: { id: link.id },
    data: {
      printLayoutSet: true,
      printHeaderLeft: sanitizeHtml(String(body.printHeaderLeft ?? "")) || null,
      printHeaderRight: sanitizeHtml(String(body.printHeaderRight ?? "")) || null,
      printFooter: sanitizeHtml(String(body.printFooter ?? "")) || null,
      printHeaderDisabled: body.printHeaderDisabled === true,
      printHeaderHeight: Number.isInteger(height) ? Math.min(300, Math.max(40, height)) : null,
    },
  });
  return NextResponse.json({ success: true, isOwn: true });
}
