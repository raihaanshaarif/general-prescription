// Creates an admin login for a clinic (license), for when a clinic has no admin yet.
//
//   LICENSE_ID=1 ADMIN_USERNAME=clinicadmin ADMIN_PASSWORD='a long password 2026' \
//     ADMIN_FIRST_NAME=Rahim ADMIN_LAST_NAME=Uddin node scripts/create-clinic-admin.js
//
// The admin manages that clinic only: its chambers, doctors, staff and settings.
// The password is never written in this file or printed.
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const prisma = new PrismaClient();

async function main() {
  const licenseId = Number(process.env.LICENSE_ID || 1);
  const username = (process.env.ADMIN_USERNAME || "").trim();
  const password = process.env.ADMIN_PASSWORD || "";
  const firstName = (process.env.ADMIN_FIRST_NAME || "Clinic").trim();
  const lastName = (process.env.ADMIN_LAST_NAME || "Admin").trim();

  if (!Number.isInteger(licenseId) || licenseId < 1) throw new Error("LICENSE_ID must be a clinic's license number, e.g. 1");
  if (!/^[A-Za-z0-9._-]{3,50}$/.test(username)) throw new Error("Set ADMIN_USERNAME (3-50 letters, digits, . _ -)");
  if (password.length < 12 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    throw new Error("Set ADMIN_PASSWORD to at least 12 characters with a letter and a number");
  }
  if (password.toLowerCase().includes(username.toLowerCase())) throw new Error("The password must not contain the username");

  const license = await prisma.license.findUnique({ where: { id: licenseId } });
  if (!license) throw new Error(`There is no license ${licenseId}`);
  if (await prisma.user.findUnique({ where: { username } })) throw new Error(`The username ${username} is taken`);

  await prisma.user.create({
    data: {
      licenseId,
      username,
      password: await bcrypt.hash(password, 10),
      firstName,
      lastName,
      userType: "admin",
      status: "active",
    },
  });
  console.log(`Admin ${username} created for ${license.clinicName} (license ${licenseId}).`);
}

main()
  .catch((e) => {
    console.error(e.message || e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
