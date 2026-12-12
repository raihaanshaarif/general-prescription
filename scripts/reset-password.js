// Sets a new password for any login, including the super admin, when nobody can sign in to reset it.
// Run it in the app's terminal on the server (Coolify → the app → Terminal):
//
//   RESET_USERNAME='superadmin' NEW_PASSWORD='a new password 2026' node scripts/reset-password.js
//
// Add RESET_2FA=1 to also turn off two-factor sign-in, if the authenticator app is lost too.
// The password is never printed. Everyone signed in as that user is signed out.
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();

async function main() {
  const username = (process.env.RESET_USERNAME || "").trim();
  const password = process.env.NEW_PASSWORD || "";
  const reset2fa = process.env.RESET_2FA === "1";

  if (!username) {
    console.error("Set RESET_USERNAME to the login name, e.g.");
    console.error("  RESET_USERNAME='superadmin' NEW_PASSWORD='a new password 2026' node scripts/reset-password.js");
    process.exit(1);
  }
  // Same rules as the app (src/lib/password-policy.ts)
  if (password.length < 8 || password.length > 100 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    console.error("NEW_PASSWORD must be 8 to 100 characters, with at least one letter and one number.");
    process.exit(1);
  }
  if (password.toLowerCase().includes(username.toLowerCase())) {
    console.error("The password must not contain the username.");
    process.exit(1);
  }

  const user = await prisma.user.findUnique({ where: { username }, select: { id: true, userType: true, licenseId: true } });
  if (!user) {
    // Show the admin logins so the right name can be picked; never any password
    const admins = await prisma.user.findMany({
      where: { userType: { in: ["superadmin", "admin"] } },
      select: { username: true, userType: true, licenseId: true },
      orderBy: { id: "asc" },
      take: 50,
    });
    console.error(`No login named "${username}". Admin logins:`);
    for (const a of admins) console.error(`  ${a.username}  (${a.userType}${a.licenseId ? `, clinic ${a.licenseId}` : ""})`);
    process.exit(1);
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      password: await bcrypt.hash(password, 10),
      mustChangePassword: false,
      // Signs out every session that was open with the old password
      sessionsValidAfter: new Date(),
      ...(reset2fa ? { totpEnabled: false, totpSecret: null } : {}),
    },
  });
  console.log(`Password changed for ${username} (${user.userType}).${reset2fa ? " Two-factor sign-in is off." : ""}`);
  console.log("Sign in with the new password now.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
