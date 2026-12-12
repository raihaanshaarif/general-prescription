import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getActiveChamberId } from "@/lib/active-chamber";
import { clinicDayStart, dateKey } from "@/lib/clinic-time";
import { QueueBoard, type QueueDoctor } from "./queue-board";

export const metadata = { title: "Waiting room", robots: { index: false } };

/** "Rahim Uddin" -> "Rahim U.": enough for a patient to know it is them, not enough to identify them. */
const shortName = (name: string) => {
  const [first, ...rest] = name.trim().split(/\s+/);
  const last = rest.at(-1);
  return last ? `${first} ${last[0].toUpperCase()}.` : first;
};

/**
 * The waiting-room screen: for each doctor at the chamber, who is in with the
 * doctor now and the next serials. Meant for a TV signed in as a staff login.
 */
export default async function QueueDisplayPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const chamberId = await getActiveChamberId();
  if (!chamberId) redirect("/select-chamber");

  const today = dateKey();
  const start = clinicDayStart(today);
  const end = clinicDayStart(dateKey(new Date(start.getTime() + 36 * 3600 * 1000)));

  const [chamber, settings, appointments] = await Promise.all([
    prisma.chamber.findUnique({ where: { id: chamberId }, select: { name: true } }),
    prisma.settings.findFirst({ select: { companyName: true } }),
    prisma.appointment.findMany({
      where: { chamberId, datetime: { gte: start, lt: end }, status: { in: ["Pending", "Confirmed", "InProgress", "Completed"] } },
      select: {
        id: true,
        serial: true,
        datetime: true,
        status: true,
        patient: { select: { name: true } },
        doctor: { select: { id: true, firstName: true, lastName: true, designation: true } },
      },
      orderBy: [{ serial: "asc" }, { datetime: "asc" }],
    }),
  ]);

  const byDoctor = new Map<number, QueueDoctor>();
  for (const a of appointments) {
    const d =
      byDoctor.get(a.doctor.id) ??
      byDoctor
        .set(a.doctor.id, {
          id: a.doctor.id,
          name: `${a.doctor.firstName} ${a.doctor.lastName}`.trim(),
          designation: a.doctor.designation ?? "",
          now: [],
          next: [],
          done: 0,
        })
        .get(a.doctor.id)!;
    const entry = { serial: a.serial, name: shortName(a.patient.name) };
    if (a.status === "InProgress") d.now.push(entry);
    else if (a.status === "Completed") d.done += 1;
    // Arrived patients are called before those who have not come in yet
    else d.next.push({ ...entry, arrived: a.status === "Confirmed" });
  }
  for (const d of byDoctor.values()) d.next.sort((x, y) => Number(y.arrived) - Number(x.arrived) || (x.serial ?? 999) - (y.serial ?? 999));

  return (
    <QueueBoard
      clinic={settings?.companyName || "Medical Clinic"}
      chamber={chamber?.name ?? ""}
      doctors={[...byDoctor.values()].sort((a, b) => a.name.localeCompare(b.name))}
    />
  );
}
