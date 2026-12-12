import { NextRequest, NextResponse } from "next/server";
import { prisma, rawPrisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/access";
import bcrypt from "bcryptjs";
import { passwordProblem } from "@/lib/password-policy";
import { validateBody, createUserSchema } from "@/lib/validations";
import { getActiveChamberId } from "@/lib/active-chamber";
import { getUserChamberIds, setUserChambers } from "@/lib/user-chambers";
import { DOCTOR_WHERE } from "@/lib/access";
import { licenseLimitProblem } from "@/lib/license-check";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type");

  let where: any = {};
  if (type === "doctor") {
    where = { ...DOCTOR_WHERE };
  } else if (type) {
    where.userType = type;
  }

  // Pickers that book for the chamber in use ask for ?chamber=active: only the
  // doctors assigned to that chamber. A chamber with no doctors assigned yet
  // (a new setup) falls back to every doctor so booking is never blocked.
  const doctorSelect = { id: true, firstName: true, lastName: true, userType: true, designation: true } as const;
  if (searchParams.get("chamber") === "active") {
    const chamberId = await getActiveChamberId();
    if (chamberId) {
      const inChamber = await prisma.user.findMany({
        where: { ...DOCTOR_WHERE, status: "active", doctorChambers: { some: { chamberId } } },
        select: doctorSelect,
        orderBy: { firstName: "asc" },
      });
      if (inChamber.length > 0) return NextResponse.json(inChamber);
    }
    const all = await prisma.user.findMany({
      where: { ...DOCTOR_WHERE, status: "active" },
      select: doctorSelect,
      orderBy: { firstName: "asc" },
    });
    return NextResponse.json(all);
  }

  // Non-admins only need doctor names for pickers; never other staff's contact details.
  if (!isAdmin(session.user as any)) {
    const doctors = await prisma.user.findMany({
      where: { ...DOCTOR_WHERE, status: "active" },
      select: { id: true, firstName: true, lastName: true, userType: true },
      orderBy: { firstName: "asc" },
    });
    return NextResponse.json(doctors);
  }

  const users = await prisma.user.findMany({
    where,
    select: {
      id: true,
      username: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
      userType: true,
      designation: true,
      status: true,
      subscriptionPlan: true,
      subscriptionExpiration: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(users);
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = session.user as any;
  if (!isAdmin(user) && user.userType !== "doctor") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();

  const validation = validateBody(createUserSchema, body);
  if (!validation.success) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }
  const data = validation.data;

  // Doctors may only add staff under themselves; only admins create doctors or admins.
  if (!isAdmin(user)) {
    if ((data.userType || "staff") !== "staff") {
      return NextResponse.json({ error: "Only an admin can add doctors or admins" }, { status: 403 });
    }
    data.doctorId = Number(user.id);
  }

  // Chambers: an admin may tick any; a doctor may only place staff in their own
  // chambers, and staff added without a choice work in all of that doctor's chambers.
  let chamberIds = data.chamberIds ?? [];
  if (!isAdmin(user)) {
    const mine = await getUserChamberIds(Number(user.id));
    chamberIds = data.chamberIds ? chamberIds.filter((id) => mine.includes(id)) : mine;
  }

  const overLimit = await licenseLimitProblem("users");
  if (overLimit) return NextResponse.json({ error: overLimit }, { status: 403 });

  try {
    // Usernames are unique across every clinic, so look in all of them
    const existing = await rawPrisma.user.findUnique({
      where: { username: data.username },
    });
    if (existing) {
      return NextResponse.json(
        { error: "Username already exists" },
        { status: 400 }
      );
    }

    const problem = passwordProblem(data.password, data.username);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });
    const hashedPassword = await bcrypt.hash(data.password, 10);

    const newUser = await prisma.user.create({
      data: {
        username: data.username,
        password: hashedPassword,
        // The person who will use the login chooses their own password at first sign-in
        mustChangePassword: true,
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email || null,
        phone: data.phone || null,
        userType: data.userType || "staff",
        practicesAsDoctor: data.userType === "admin" && data.practicesAsDoctor === true,
        designation: data.designation || null,
        consultationFee: data.consultationFee ?? 0,
        followUpFee: data.followUpFee ?? 0,
        reportFee: data.reportFee ?? 0,
        doctorId: data.doctorId ?? null,
        status: "active",
        subscriptionPlan: "basic",
        // No per-user expiry: access is governed by the app license (lib/license-check).
        subscriptionExpiration: null,
      },
    });

    await setUserChambers(newUser.id, newUser.userType, chamberIds, newUser.practicesAsDoctor);

    return NextResponse.json(
      { id: newUser.id, username: newUser.username },
      { status: 201 }
    );
  } catch (err: any) {
    console.error("Failed to create user:", err);
    return NextResponse.json(
      { error: "Failed to create user" },
      { status: 500 }
    );
  }
}
