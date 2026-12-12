// Creates the super admin login and the app license, once.
//
//   SUPERADMIN_PASSWORD='a long password' node scripts/create-superadmin.js
//
// SUPERADMIN_USERNAME is optional (default "superadmin"). The password is never written in this
// file or printed, because the code is on GitHub and anyone who reads it could sign in.
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();

async function main() {
  const username = (process.env.SUPERADMIN_USERNAME || "superadmin").trim();
  const password = process.env.SUPERADMIN_PASSWORD || "";

  if (password.length < 12 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    console.error("Set SUPERADMIN_PASSWORD to at least 12 characters with a letter and a number, e.g.");
    console.error("  SUPERADMIN_PASSWORD='your long password 2026' node scripts/create-superadmin.js");
    process.exit(1);
  }
  if (password.toLowerCase().includes(username.toLowerCase())) {
    console.error("The password must not contain the username.");
    process.exit(1);
  }

  const existing = await prisma.user.findUnique({ where: { username } });
  if (existing) {
    console.log("Super admin already exists:", username, "- nothing changed.");
    return;
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  await prisma.user.create({
    data: {
      username,
      password: hashedPassword,
      firstName: "Super",
      lastName: "Admin",
      email: "superadmin@system.local",
      userType: "superadmin",
      status: "active",
      subscriptionPlan: "lifetime",
      subscriptionExpiration: null,
      // The super admin belongs to no clinic
      licenseId: null,
    },
  });

  // The database migration creates license 1 for the first clinic; make sure it is there
  const licenseExists = await prisma.license.findUnique({ where: { id: 1 } });
  if (!licenseExists) {
    await prisma.license.create({ data: { id: 1, clinicName: "Dental Clinic", isActive: true, plan: "trial" } });
  }

  console.log("Super admin created:", username);
  console.log("Set the clinic's plan, expiry and limits on the Super Admin page.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
