import { UserType, UserStatus } from "@prisma/client";
import bcrypt from "bcryptjs";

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
      clinicName: "Medical Care Clinic",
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
      companyName: "Medical Care Clinic",
      companyTagline: "Your Health, Our Priority",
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
      email: "admin@medicalclinic.local",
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
      email: "doctor@medicalclinic.local",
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
      email: "doctor2@medicalclinic.local",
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
      email: "staff@medicalclinic.local",
      phone: "01700000003",
      userType: UserType.staff,
      designation: "Clinic Assistant",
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
      email: "staff2@medicalclinic.local",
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
      email: "supervisor@medicalclinic.local",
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
    "Fever",
    "Cough",
    "Headache",
    "Abdominal Pain",
    "Chest Pain",
    "Shortness of Breath",
    "Vomiting",
    "Diarrhoea",
    "Body Ache",
    "Weakness",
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
  const investigations = [
    "CBC",
    "Random Blood Sugar",
    "HbA1c",
    "Lipid Profile",
    "Serum Creatinine",
    "SGPT",
    "Urine R/E",
    "Chest X-Ray (P/A view)",
    "ECG",
    "Ultrasonography of Whole Abdomen",
  ];
  for (const name of investigations) {
    await prisma.investigation.create({ data: { name } });
  }

  // Seed Diagnosis
  const diagnoses: { name: string; category: string }[] = [
    { name: "Viral Fever", category: "Infection" },
    { name: "Upper Respiratory Tract Infection", category: "Infection" },
    { name: "Urinary Tract Infection", category: "Infection" },
    { name: "Acute Gastroenteritis", category: "Gastrointestinal" },
    { name: "Gastritis", category: "Gastrointestinal" },
    { name: "Hypertension", category: "Cardiovascular" },
    { name: "Type 2 Diabetes Mellitus", category: "Endocrine" },
    { name: "Bronchial Asthma", category: "Respiratory" },
    { name: "Migraine", category: "Neurological" },
    { name: "Iron Deficiency Anaemia", category: "Haematology" },
  ];
  for (const data of diagnoses) {
    if (!(await prisma.diagnosis.findFirst({ where: { name: data.name } }))) {
      await prisma.diagnosis.create({ data });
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
  // The migrations ship some of these already
  for (const name of dosages) {
    if (!(await prisma.medicineDosage.findFirst({ where: { name } }))) await prisma.medicineDosage.create({ data: { name } });
  }

  // Meal and duration options for the medicine form (the migration seeds the same lists)
  const meals = ["After Meal", "Before Meal", "With Meal", "Empty Stomach", "At Bedtime"];
  if ((await prisma.medicineMeal.count()) === 0) {
    for (const name of meals) await prisma.medicineMeal.create({ data: { name } });
  }
  const durations = [
    "Once", "1 day", "3 days", "5 days", "7 days", "10 days", "15 days", "1 month", "3 months", "Continue",
  ];
  if ((await prisma.medicineDuration.count()) === 0) {
    for (const name of durations) await prisma.medicineDuration.create({ data: { name } });
  }

  // Seed Medicines
  const medicines = [
    "Paracetamol 500mg",
    "Amoxicillin 500mg",
    "Azithromycin 500mg",
    "Cetirizine 10mg",
    "Omeprazole 20mg",
    "Metformin 500mg",
    "Amlodipine 5mg",
    "Salbutamol Inhaler",
    "Oral Rehydration Salt",
    "Ibuprofen 400mg",
  ];
  for (const name of medicines) {
    // Shared list, not clinic 1's own: written without a clinic
    await rawPrisma.medicine.create({ data: { name } });
  }

  // Seed Suggestions
  const suggestions = [
    { name: "Take adequate rest", type: "general" },
    { name: "Drink plenty of water", type: "general" },
    { name: "Avoid oily and spicy food", type: "dietary" },
    { name: "Reduce salt intake", type: "dietary" },
    { name: "Avoid smoking", type: "lifestyle" },
    { name: "Walk 30 minutes daily", type: "lifestyle" },
    { name: "Follow up after 7 days", type: "follow_up" },
  ];
  for (const s of suggestions) {
    // Shared default advice, not clinic 1's own
    await rawPrisma.suggestion.create({ data: s });
  }

  // Seed Inventory Categories
  const categories = ["Medical Supplies", "Instruments", "Consumables", "Equipment"];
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
