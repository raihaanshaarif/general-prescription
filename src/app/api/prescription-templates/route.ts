import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { denyUnlessClinical } from "@/lib/access";
import { z } from "zod";

// Medicines and advice are lists of objects; cap their size so one request can't store megabytes.
const templateSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  name: z.string().max(200).optional(),
  type: z.enum(["medicine", "suggestion", "advice", "full"]).optional(),
  medicines: z.array(z.record(z.string(), z.unknown())).max(100).nullable().optional(),
  suggestions: z.array(z.unknown()).max(100).nullable().optional(),
});

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = session.user as any;
  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type"); // "medicine" or "advice"

  const where: any = { createdBy: user.id };
  if (type) where.type = type;

  const templates = await prisma.prescriptionTemplate.findMany({
    where,
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(templates);
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const notAllowed = denyUnlessClinical(session.user as any, "change prescription templates");
  if (notAllowed) return notAllowed;

  const user = session.user as any;
  const parsed = templateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid template" }, { status: 400 });
  }
  const body = parsed.data;
  if (!body.name) {
    return NextResponse.json({ error: "Template name is required" }, { status: 400 });
  }

  const name = String(body.name).trim();
  const type = body.type || "medicine";

  // Saving under a name that already exists updates that template instead of adding a second one
  const existing = await prisma.prescriptionTemplate.findFirst({
    where: { createdBy: user.id, type, name: { equals: name, mode: "insensitive" } },
  });
  if (existing) {
    const template = await prisma.prescriptionTemplate.update({
      where: { id: existing.id },
      data: { medicines: (body.medicines ?? undefined) as any, suggestions: (body.suggestions ?? undefined) as any },
    });
    return NextResponse.json(template, { status: 200 });
  }

  const template = await prisma.prescriptionTemplate.create({
    data: {
      name,
      type,
      medicines: (body.medicines ?? undefined) as any,
      suggestions: (body.suggestions ?? undefined) as any,
      createdBy: user.id,
    },
  });

  return NextResponse.json(template, { status: 201 });
}

export async function PUT(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const notAllowed = denyUnlessClinical(session.user as any, "change prescription templates");
  if (notAllowed) return notAllowed;

  const user = session.user as any;
  const parsed = templateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid template" }, { status: 400 });
  }
  const body = parsed.data;

  if (!body.id) {
    return NextResponse.json({ error: "Template ID required" }, { status: 400 });
  }

  // Verify ownership
  const existing = await prisma.prescriptionTemplate.findFirst({
    where: { id: body.id, createdBy: user.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Template not found" }, { status: 404 });
  }

  const template = await prisma.prescriptionTemplate.update({
    where: { id: body.id },
    data: {
      ...(body.name && { name: body.name.trim() }),
      ...(body.medicines !== undefined && { medicines: (body.medicines ?? undefined) as any }),
      ...(body.suggestions !== undefined && { suggestions: (body.suggestions ?? undefined) as any }),
    },
  });

  return NextResponse.json(template);
}

export async function DELETE(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const notAllowed = denyUnlessClinical(session.user as any, "change prescription templates");
  if (notAllowed) return notAllowed;

  const user = session.user as any;
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

  // Verify ownership
  const existing = await prisma.prescriptionTemplate.findFirst({
    where: { id: parseInt(id), createdBy: user.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Template not found" }, { status: 404 });
  }

  await prisma.prescriptionTemplate.delete({ where: { id: parseInt(id) } });
  return NextResponse.json({ success: true });
}
