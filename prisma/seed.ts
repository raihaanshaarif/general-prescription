import { UserType, UserStatus } from "@prisma/client";
import bcrypt from "bcryptjs";
import { DIAGNOSIS_OPTIONS_WITH_CATEGORIES, TREATMENT_OPTIONS_WITH_CATEGORIES } from "@/lib/teeth";

// Demo data is written as clinic 1 (withLicense below); the license and the super admin, who
// belong to no clinic, go through the unguarded client.
import { prisma, rawPrisma, withLicense } from "@/lib/db";

async function main() {
  // The seed creates users with the password "demo"; never let it touch a real database.
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed demo users in production (NODE_ENV=production).");
  }
  console.log("🌱 Seeding database...");

  // License 1 is the demo clinic; the migration creates it, this keeps the seed safe on its own
  await rawPrisma.license.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      clinicName: "Dental Care Clinic",
      isActive: true,
      plan: "professional",
      startDate: new Date(),
      expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
    },
  });

  // Create default settings
  await prisma.settings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      companyName: "Dental Care Clinic",
      companyTagline: "Your Smile, Our Priority",
    },
  });

  // Create demo users (matching original credentials)
  const hashedPassword = await bcrypt.hash("demo", 10);
  const superadminPassword = await bcrypt.hash("superadmin123", 10);

  // Create superadmin user first
  const superadmin = await rawPrisma.user.upsert({
    where: { username: "superadmin" },
    update: {},
    create: {
      username: "superadmin",
      password: superadminPassword,
      firstName: "Super",
      lastName: "Admin",
      email: "superadmin@system.local",
      phone: "01700000099",
      userType: UserType.superadmin,
      designation: "System Super Administrator",
      status: UserStatus.active,
      subscriptionPlan: "lifetime",
      subscriptionExpiration: new Date("2099-12-31"),
      // The super admin belongs to no clinic
      licenseId: null,
    },
  });

  console.log("✅ Superadmin created:");
  console.log("   Username: superadmin");
  console.log("   Password: superadmin123");

  const admin = await prisma.user.upsert({
    where: { username: "demo" },
    update: {},
    create: {
      username: "demo",
      password: hashedPassword,
      firstName: "Admin",
      lastName: "User",
      email: "admin@dentalclinic.com",
      phone: "01700000000",
      userType: UserType.admin,
      designation: "System Administrator",
      status: UserStatus.active,
      subscriptionPlan: "premium",
      subscriptionExpiration: null,
    },
  });

  const doctor1 = await prisma.user.upsert({
    where: { username: "doctor" },
    update: {},
    create: {
      username: "doctor",
      password: hashedPassword,
      firstName: "Dr. Wahidul",
      lastName: "Islam",
      email: "doctor@dentalclinic.com",
      phone: "01700000001",
      userType: UserType.doctor,
      designation: "Senior Dentist",
      status: UserStatus.active,
      subscriptionPlan: "premium",
      subscriptionExpiration: null,
    },
  });

  const doctor2 = await prisma.user.upsert({
    where: { username: "doctor2" },
    update: {},
    create: {
      username: "doctor2",
      password: hashedPassword,
      firstName: "Dr. Sarah",
      lastName: "Ahmed",
      email: "doctor2@dentalclinic.com",
      phone: "01700000002",
      userType: UserType.doctor,
      designation: "Orthodontist",
      status: UserStatus.active,
      subscriptionPlan: "premium",
      subscriptionExpiration: null,
    },
  });

  await prisma.user.upsert({
    where: { username: "staff" },
    update: {},
    create: {
      username: "staff",
      password: hashedPassword,
      firstName: "Staff",
      lastName: "Member",
      email: "staff@dentalclinic.com",
      phone: "01700000003",
      userType: UserType.staff,
      designation: "Dental Assistant",
      doctorId: doctor1.id,
      status: UserStatus.active,
      subscriptionPlan: "basic",
      subscriptionExpiration: null,
    },
  });

  await prisma.user.upsert({
    where: { username: "staff2" },
    update: {},
    create: {
      username: "staff2",
      password: hashedPassword,
      firstName: "Staff",
      lastName: "Two",
      email: "staff2@dentalclinic.com",
      phone: "01700000004",
      userType: UserType.staff,
      designation: "Receptionist",
      doctorId: doctor2.id,
      status: UserStatus.active,
      subscriptionPlan: "basic",
      subscriptionExpiration: null,
    },
  });

  await prisma.user.upsert({
    where: { username: "supervisor" },
    update: {},
    create: {
      username: "supervisor",
      password: hashedPassword,
      firstName: "Supervisor",
      lastName: "User",
      email: "supervisor@dentalclinic.com",
      phone: "01700000005",
      userType: UserType.supervisor,
      designation: "Clinic Supervisor",
      status: UserStatus.active,
      subscriptionPlan: "premium",
      subscriptionExpiration: null,
    },
  });

  // Seed Chief Complaints
  const chiefComplaints = [
    "Toothache",
    "Bleeding Gums",
    "Sensitivity",
    "Broken Tooth",
    "Swelling",
    "Bad Breath",
    "Loose Tooth",
    "Jaw Pain",
    "Discoloration",
    "Missing Tooth",
  ];
  for (const name of chiefComplaints) {
    await prisma.chiefComplaint.create({ data: { name } });
  }

  // Seed Systemic Alerts
  const systemicAlerts = [
    "Diabetes",
    "Hypertension",
    "Heart Disease",
    "Asthma",
    "Allergy to Penicillin",
    "Allergy to Latex",
    "Pregnancy",
    "HIV/AIDS",
    "Hepatitis B",
    "Epilepsy",
  ];
  for (const name of systemicAlerts) {
    await prisma.systemicAlert.create({ data: { name } });
  }

  // Seed Investigations
  // toothMode: "teeth" asks for teeth in the prescription editor, "jaw" for a jaw, "none" for neither
  const investigations: { name: string; toothMode: string }[] = [
    { name: "X-Ray (Periapical)", toothMode: "teeth" },
    { name: "X-Ray (OPG)", toothMode: "none" },
    { name: "X-Ray (Bitewing)", toothMode: "teeth" },
    { name: "X-Ray (Occlusal)", toothMode: "jaw" },
    { name: "CBCT Scan", toothMode: "teeth" },
    { name: "Blood Test (CBC)", toothMode: "none" },
    { name: "Blood Sugar Test", toothMode: "none" },
    { name: "Biopsy", toothMode: "none" },
    { name: "Pulp Vitality Test", toothMode: "teeth" },
  ];
  for (const data of investigations) {
    await prisma.investigation.create({ data });
  }

  // Seed Diagnosis with the same labels and parent categories currently used in the treatment-plan UI.
  for (const item of DIAGNOSIS_OPTIONS_WITH_CATEGORIES) {
    const existing = (await prisma.diagnosis.findFirst({ where: { name: item.name } })) as
      | { id: number; name: string; category?: string | null }
      | null;
    if (!existing) {
      await prisma.diagnosis.create({ data: { name: item.name, category: item.category } });
    } else if (!existing.category) {
      await prisma.diagnosis.update({ where: { id: existing.id }, data: { category: item.category } });
    }
  }

  // Seed Treatment Plans with the same grouped option names used in the treatment-plan UI.
  for (const item of TREATMENT_OPTIONS_WITH_CATEGORIES) {
    const existing = (await prisma.treatmentPlan.findFirst({ where: { name: item.name } })) as
      | { id: number; name: string; category?: string | null }
      | null;
    if (!existing) {
      await prisma.treatmentPlan.create({ data: { name: item.name, category: item.category } });
    } else if (!existing.category) {
      await prisma.treatmentPlan.update({ where: { id: existing.id }, data: { category: item.category } });
    }
  }

  // Seed Medicine Dosages
  const dosages = [
    "1+0+1",
    "1+1+1",
    "0+0+1",
    "1+0+0",
    "0+1+0",
    "1+1+1+1",
    "SOS",
    "Once Daily",
    "Twice Daily",
    "Thrice Daily",
  ];
  for (const name of dosages) {
    await prisma.medicineDosage.create({ data: { name } });
  }

  // Meal and duration options for the medicine form (the migration seeds the same lists)
  const meals = ["খাবার পরে", "খাবার আগে", "খাবারের সাথে", "খালি পেটে", "রাতে ঘুমানোর আগে", "After Meal", "Before Meal"];
  if ((await prisma.medicineMeal.count()) === 0) {
    for (const name of meals) await prisma.medicineMeal.create({ data: { name } });
  }
  const durations = [
    "Once", "1 day", "3 days", "5 days", "7 days", "10 days", "15 days", "1 month", "3 months", "Continue",
    "৩ দিন", "৫ দিন", "৭ দিন", "১০ দিন", "১৫ দিন", "১ মাস", "চলবে",
  ];
  if ((await prisma.medicineDuration.count()) === 0) {
    for (const name of durations) await prisma.medicineDuration.create({ data: { name } });
  }

  // Seed Medicines
  const medicines = [
    "Amoxicillin 500mg",
    "Metronidazole 400mg",
    "Ibuprofen 400mg",
    "Paracetamol 500mg",
    "Clindamycin 300mg",
    "Diclofenac 50mg",
    "Chlorhexidine Mouthwash",
    "Fluconazole 150mg",
    "Dexamethasone 0.5mg",
    "Omeprazole 20mg",
  ];
  for (const name of medicines) {
    // Shared list, not clinic 1's own: written without a clinic
    await rawPrisma.medicine.create({ data: { name } });
  }

  // Seed Suggestions
  const suggestions = [
    { name: "Brush twice daily", type: "oral_hygiene" },
    { name: "Use soft bristle toothbrush", type: "oral_hygiene" },
    { name: "Floss daily", type: "oral_hygiene" },
    { name: "Avoid hard food", type: "dietary" },
    { name: "Avoid cold drinks", type: "dietary" },
    { name: "Avoid smoking", type: "lifestyle" },
    { name: "Use mouthwash after meals", type: "oral_hygiene" },
    { name: "Follow up after 7 days", type: "follow_up" },
  ];
  for (const s of suggestions) {
    // Shared default advice, not clinic 1's own
    await rawPrisma.suggestion.create({ data: s });
  }

  // Seed Inventory Categories
  const categories = ["Dental Materials", "Instruments", "Consumables", "Equipment"];
  for (const name of categories) {
    await prisma.inventoryCategory.create({ data: { name } });
  }

  // Seed Inventory Stores
  const stores = ["Main Store", "Branch Store", "Emergency Stock"];
  for (const name of stores) {
    await prisma.inventoryStore.create({ data: { name } });
  }

  // Seed sample patients
  const patients = [
    { name: "Rahim Uddin", phone: "01811111111", gender: "Male", createdBy: admin.id },
    { name: "Fatima Begum", phone: "01822222222", gender: "Female", createdBy: doctor1.id },
    { name: "Kamal Hossain", phone: "01833333333", gender: "Male", createdBy: doctor1.id },
  ];
  for (const [i, p] of patients.entries()) {
    await prisma.patient.create({ data: { ...p, patientNo: i + 1 } });
  }

  console.log("✅ Database seeded successfully!");
}

withLicense(1, main)
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await rawPrisma.$disconnect();
  });
