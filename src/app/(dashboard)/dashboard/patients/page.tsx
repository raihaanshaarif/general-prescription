import { parseSearch } from "@/lib/search";
import { CLOSED_BILL_STATUSES, getPatientDues } from "@/lib/patient-dues";
import { clinicDayStart } from "@/lib/clinic-time";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { patientScope, auditView } from "@/lib/access";
import { redirect } from "next/navigation";
import { PatientListClient } from "./patient-list-client";

export default async function PatientsPage(
  props: {
    searchParams: Promise<{ page?: string; limit?: string; q?: string; gender?: string; due?: string; from?: string; to?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const session = await auth();
  if (!session?.user) redirect("/login");
  await auditView(session.user as any, "view /dashboard/patients");

  const user = session.user as any;
  const page = Math.max(1, parseInt(searchParams.page || "1"));
  const limit = Math.max(1, Math.min(100, parseInt(searchParams.limit || "30")));

  const search = parseSearch(searchParams.q);
  const contains = { contains: search.text, mode: "insensitive" as const };
  // Filters: gender, whether they owe money, and when they were registered
  const isDay = (v?: string) => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const filters = {
    gender: ["Male", "Female", "Other"].find((g) => g.toLowerCase() === (searchParams.gender ?? "").toLowerCase()) ?? "",
    due: searchParams.due === "owing" || searchParams.due === "clear" ? searchParams.due : "",
    from: isDay(searchParams.from) ? searchParams.from! : "",
    to: isDay(searchParams.to) ? searchParams.to! : "",
  };
  const owing = { bills: { some: { dueAmount: { gt: 0 }, billStatus: { notIn: CLOSED_BILL_STATUSES } } } };
  const filterWhere: Prisma.PatientWhereInput[] = [
    ...(filters.gender ? [{ gender: { equals: filters.gender, mode: "insensitive" as const } }] : []),
    ...(filters.due === "owing" ? [owing] : filters.due === "clear" ? [{ NOT: owing }] : []),
    ...(filters.from ? [{ createdAt: { gte: clinicDayStart(filters.from) } }] : []),
    // Up to the end of the "to" day
    ...(filters.to ? [{ createdAt: { lt: new Date(clinicDayStart(filters.to).getTime() + 86_400_000) } }] : []),
  ];

  const searchWhere = search.text
    ? {
        AND: [
          patientScope(user),
          {
            OR: [
              ...(search.id !== null && search.kind !== "appointment" ? [{ patientNo: search.id }] : []),
              ...(search.kind === "patient" || search.kind === "appointment"
                ? []
                : [{ name: contains }, { phone: { contains: search.text } }, { email: contains }]),
              ...(search.kind === "appointment" && search.id !== null ? [{ appointments: { some: { id: search.id } } }] : []),
            ],
          },
        ],
      }
    : patientScope(user);
  const where = filterWhere.length ? { AND: [searchWhere, ...filterWhere] } : searchWhere;

  const [patients, totalCount] = await Promise.all([
    prisma.patient.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        _count: { select: { appointments: true, bills: true } },
      },
    }),
    prisma.patient.count({ where }),
  ]);

  const dues = await getPatientDues(patients.map((p) => p.id));

  return (
    <PatientListClient
      patients={patients.map((p) => ({
        id: p.id,
        patientNo: p.patientNo,
        name: p.name,
        due: dues[p.id] ?? 0,
        phone: p.phone || "",
        gender: p.gender || "",
        email: p.email || "",
        appointmentCount: p._count.appointments,
        billingCount: p._count.bills,
        createdAt: p.createdAt.toISOString(),
      }))}
      query={search.text}
      filters={filters}
      totalCount={totalCount}
      page={page}
      limit={limit}
    />
  );
}
