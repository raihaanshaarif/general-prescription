const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

async function main() {
  const existing = await prisma.chamber.count();
  if (existing > 0) {
    console.log("Chambers already exist, skipping seed");
    return;
  }

  const mainChamber = await prisma.chamber.create({
    data: {
      name: "Main Chamber",
      address: "123 Main Street, Dhaka",
      phone: "01700000000",
      isDefault: true,
      printHeaderLeft:
        "<p><strong>Dr. Sarah Ahmed</strong></p><p>BDS, MS (Orthodontics)</p><p>Senior Orthodontist</p>",
      printHeaderRight:
        "<p><strong>Dental Care Clinic</strong></p><p>123 Main Street, Dhaka</p><p>Phone: 01700000000</p>",
      printFooter: '<p style="text-align:center">Thank you for visiting us!</p>',
    },
  });

  const branchChamber = await prisma.chamber.create({
    data: {
      name: "Branch Chamber",
      address: "456 Branch Road, Dhanmondi",
      phone: "01711111111",
      isDefault: false,
      printHeaderLeft:
        "<p><strong>Dr. Sarah Ahmed</strong></p><p>BDS, MS (Orthodontics)</p>",
      printHeaderRight:
        "<p><strong>Dhanmondi Branch</strong></p><p>456 Branch Road</p><p>Phone: 01711111111</p>",
    },
  });

  const doctors = await prisma.user.findMany({ where: { userType: "doctor" } });
  for (const d of doctors) {
    await prisma.doctorChamber.create({
      data: { doctorId: d.id, chamberId: mainChamber.id },
    });
    await prisma.doctorChamber.create({
      data: { doctorId: d.id, chamberId: branchChamber.id },
    });
  }

  console.log(`Created 2 chambers and assigned ${doctors.length} doctors to both.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
