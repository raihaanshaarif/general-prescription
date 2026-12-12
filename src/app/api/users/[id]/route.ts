import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/access";
import bcrypt from "bcryptjs";
import { passwordProblem } from "@/lib/password-policy";
import { validateBody, updateUserSchema } from "@/lib/validations";
import { doctorManagesUser, getUserChamberIds, setUserChambers } from "@/lib/user-chambers";
import { licenseLimitProblem } from "@/lib/license-check";

export async function GET(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: parseInt(params.id) },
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
      doctorId: true,
      practicesAsDoctor: true,
      consultationFee: true,
      followUpFee: true,
      reportFee: true,
    },
  });

  // Admins see anyone; others see themselves, and doctors see their own staff.
  const me = session.user as any;
  const allowed =
    !!user &&
    (isAdmin(me) || user.id === Number(me.id) || (me.userType === "doctor" && (await doctorManagesUser(Number(me.id), user.id))));
  if (!user || !allowed) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  return NextResponse.json({ ...user, chamberIds: await getUserChamberIds(user.id) });
}

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const currentUser = session.user as any;
  const targetId = parseInt(params.id);
  // Admins manage everyone. A doctor manages the staff and supervisors of their own chambers.
  const actingAsDoctor = currentUser.userType === "doctor";
  if (!isAdmin(currentUser) && !(actingAsDoctor && (await doctorManagesUser(Number(currentUser.id), targetId)))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();

  const validation = validateBody(updateUserSchema, body);
  if (!validation.success) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }
  const data = validation.data;

  if (actingAsDoctor) {
    if (data.userType !== undefined && !["staff", "supervisor"].includes(data.userType)) {
      return NextResponse.json({ error: "Only an admin can make someone a doctor or admin" }, { status: 403 });
    }
    // The doctor's own chambers can be ticked or unticked; links to other doctors' chambers stay as they are
    if (data.chamberIds !== undefined) {
      const mine = await getUserChamberIds(Number(currentUser.id));
      const current = await getUserChamberIds(targetId);
      data.chamberIds = [
        ...current.filter((id) => !mine.includes(id)),
        ...data.chamberIds.filter((id) => mine.includes(id)),
      ];
    }
    delete data.doctorId;
    delete data.practicesAsDoctor;
    delete data.consultationFee;
    delete data.followUpFee;
    delete data.reportFee;
  }

  // Disabling your own login would lock you out with nobody signed in to undo it
  if (data.status === "inactive" && parseInt(params.id) === Number(currentUser.id)) {
    return NextResponse.json({ error: "You cannot set your own login to inactive" }, { status: 400 });
  }

  // Turning a login back on counts against the plan's user limit, the same as adding one
  if (data.status === "active") {
    const target = await prisma.user.findUnique({ where: { id: targetId }, select: { status: true } });
    if (target && target.status !== "active") {
      const overLimit = await licenseLimitProblem("users");
      if (overLimit) return NextResponse.json({ error: overLimit }, { status: 403 });
    }
  }

  try {
    const updateData: any = {};
    if (data.firstName !== undefined) updateData.firstName = data.firstName;
    if (data.lastName !== undefined) updateData.lastName = data.lastName;
    if (data.email !== undefined) updateData.email = data.email || null;
    if (data.phone !== undefined) updateData.phone = data.phone || null;
    if (data.userType !== undefined) updateData.userType = data.userType;
    if (data.designation !== undefined) updateData.designation = data.designation || null;
    if (data.status !== undefined) updateData.status = data.status;
    if (data.doctorId !== undefined) updateData.doctorId = data.doctorId ?? null;
    if (data.practicesAsDoctor !== undefined) updateData.practicesAsDoctor = data.practicesAsDoctor;
    for (const fee of ["consultationFee", "followUpFee", "reportFee"] as const) {
      if (data[fee] !== undefined) updateData[fee] = data[fee];
    }

    // Handle password change
    if (data.newPassword && data.newPassword.trim().length > 0) {
      const target = await prisma.user.findUnique({ where: { id: parseInt(params.id) }, select: { username: true } });
      const problem = passwordProblem(data.newPassword, target?.username);
      if (problem) return NextResponse.json({ error: problem }, { status: 400 });
      updateData.password = await bcrypt.hash(data.newPassword, 10);
      // Signs the user out everywhere; someone else set this password, so they choose a new one at next login
      updateData.sessionsValidAfter = new Date();
      updateData.mustChangePassword = parseInt(params.id) !== Number(currentUser.id);
    }

    const updated = await prisma.user.update({
      where: { id: parseInt(params.id) },
      data: updateData,
    });

    // Chambers are only touched when the form sent them; a role change re-files the links
    if (data.chamberIds !== undefined) {
      await setUserChambers(updated.id, updated.userType, data.chamberIds, updated.practicesAsDoctor);
    } else if (data.userType !== undefined) {
      await setUserChambers(updated.id, updated.userType, await getUserChamberIds(updated.id));
    }

    return NextResponse.json({ id: updated.id, success: true });
  } catch (err: any) {
    console.error("Failed to update user:", err);
    return NextResponse.json(
      { error: "Failed to update user" },
      { status: 500 }
    );
  }
}
