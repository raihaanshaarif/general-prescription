import { auth } from "./auth";
import { prisma } from "./db";

/**
 * Get the active chamber id from the session.
 * Falls back to default chamber if none set (admin behavior).
 * Returns null only when there's truly no chamber to use.
 */
export async function getActiveChamberId(): Promise<number | null> {
  const session = await auth();
  if (!session?.user) return null;

  const user = session.user as any;
  if (user.activeChamberId) {
    return parseInt(user.activeChamberId);
  }

  // Only admins fall back to the default chamber; everyone else must pick one of theirs.
  if (user.userType !== "admin" && user.userType !== "superadmin") return null;
  const defaultChamber = await prisma.chamber.findFirst({
    where: { isDefault: true },
  });
  return defaultChamber?.id || null;
}

/**
 * Get the chambers a user is allowed to access.
 * - Admin: all chambers
 * - Doctor: only their assigned chambers
 * - Staff: the chambers they are assigned to
 */
export async function getUserChambers(userId: number, userType: string) {
  if (userType === "admin" || userType === "superadmin") {
    return prisma.chamber.findMany({
      orderBy: [{ isDefault: "desc" }, { name: "asc" }],
    });
  }

  if (userType === "doctor") {
    const links = await prisma.doctorChamber.findMany({
      where: { doctorId: userId },
      include: { chamber: true },
      orderBy: { chamber: { name: "asc" } },
    });
    return links.map((l) => l.chamber);
  }

  if (userType === "staff" || userType === "supervisor") {
    const links = await prisma.staffChamber.findMany({
      where: { staffId: userId },
      include: { chamber: true },
      orderBy: { chamber: { name: "asc" } },
    });
    return links.map((l) => l.chamber);
  }

  return [];
}
