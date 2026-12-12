import { prisma } from "@/lib/db";

/**
 * Sets the chambers a user works at. Doctors are linked through DoctorChamber
 * and everyone else (staff, supervisors) through StaffChamber; admins work
 * everywhere and need no links, unless they also practise as a doctor, in which
 * case they get doctor links (for booking pickers and print layouts).
 *
 * Existing doctor links that stay are left untouched because each one holds
 * that doctor's own print layout for the chamber.
 */
export async function setUserChambers(userId: number, userType: string, chamberIds: number[], practicesAsDoctor = false) {
  const wanted = Array.from(new Set(chamberIds.filter(Number.isInteger)));
  const valid = (
    await prisma.chamber.findMany({ where: { id: { in: wanted } }, select: { id: true } })
  ).map((c) => c.id);

  await prisma.$transaction(async (tx) => {
    if (userType === "doctor" || practicesAsDoctor) {
      await tx.staffChamber.deleteMany({ where: { staffId: userId } });
      await tx.doctorChamber.deleteMany({ where: { doctorId: userId, chamberId: { notIn: valid } } });
      if (valid.length > 0) {
        await tx.doctorChamber.createMany({
          data: valid.map((chamberId) => ({ doctorId: userId, chamberId })),
          skipDuplicates: true,
        });
      }
    } else if (userType === "staff" || userType === "supervisor") {
      await tx.doctorChamber.deleteMany({ where: { doctorId: userId } });
      await tx.staffChamber.deleteMany({ where: { staffId: userId, chamberId: { notIn: valid } } });
      if (valid.length > 0) {
        await tx.staffChamber.createMany({
          data: valid.map((chamberId) => ({ staffId: userId, chamberId })),
          skipDuplicates: true,
        });
      }
    }
  });
}

/** The chamber ids a user works at, whichever way they are linked. */
export async function getUserChamberIds(userId: number): Promise<number[]> {
  const [asDoctor, asStaff] = await Promise.all([
    prisma.doctorChamber.findMany({ where: { doctorId: userId }, select: { chamberId: true } }),
    prisma.staffChamber.findMany({ where: { staffId: userId }, select: { chamberId: true } }),
  ]);
  return Array.from(new Set([...asDoctor, ...asStaff].map((l) => l.chamberId)));
}

/**
 * Whether a doctor may manage this user: a staff member or supervisor who works at
 * one of the doctor's chambers (or was added by the doctor before chambers existed).
 */
export async function doctorManagesUser(doctorId: number, targetId: number): Promise<boolean> {
  if (!Number.isInteger(doctorId) || !Number.isInteger(targetId)) return false;
  const hit = await prisma.user.findFirst({
    where: {
      id: targetId,
      userType: { in: ["staff", "supervisor"] },
      OR: [
        { doctorId },
        { staffChambers: { some: { chamber: { doctorChambers: { some: { doctorId } } } } } },
      ],
    },
    select: { id: true },
  });
  return !!hit;
}
