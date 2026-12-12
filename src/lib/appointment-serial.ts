import { prisma } from "./db";
import { DEFAULT_TIME_ZONE, clinicDayStart, dateKey } from "./clinic-time";

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/** The clinic day (midnight to midnight, clinic time) that a moment falls in. */
export function clinicDay(moment: Date) {
  const day = dateKey(moment);
  const gte = clinicDayStart(day);
  const lt = clinicDayStart(dateKey(new Date(gte.getTime() + 36 * 3600 * 1000)));
  return { day, gte, lt };
}

/**
 * Next queue number for a doctor at a chamber on the appointment's day. Takes a
 * lock for that doctor and day so two receptionists booking at once never get
 * the same number. Numbers are never reused: a cancelled patient keeps theirs.
 */
export async function nextSerial(tx: Tx, doctorId: number, chamberId: number | null, datetime: Date, excludeId?: number) {
  const { day, gte, lt } = clinicDay(datetime);
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${doctorId}::int, ${Number(day.replace(/-/g, "")) % 2147483647}::int)`;
  const top = await tx.appointment.aggregate({
    where: { doctorId, chamberId, datetime: { gte, lt }, ...(excludeId && { id: { not: excludeId } }) },
    _max: { serial: true },
  });
  return (top._max.serial ?? 0) + 1;
}

/** A moment shown as the clinic's local time, e.g. "10:30 AM". */
const at = (d: Date) =>
  d.toLocaleTimeString("en-GB", { timeZone: process.env.TZ || DEFAULT_TIME_ZONE, hour: "2-digit", minute: "2-digit", hour12: true });

/**
 * Bookings that clash with a new or moved appointment, as sentences for the
 * receptionist: the same patient already booked that day, or the doctor
 * already has someone within ten minutes of that time. Cancelled ones are ignored.
 */
export async function findBookingConflicts(opts: {
  patientId: number;
  doctorId: number;
  datetime: Date;
  excludeId?: number;
}): Promise<string[]> {
  const { gte, lt } = clinicDay(opts.datetime);
  const near = 10 * 60 * 1000;
  const notThis = opts.excludeId ? { id: { not: opts.excludeId } } : {};
  const [samePatient, sameSlot] = await Promise.all([
    prisma.appointment.findMany({
      where: { patientId: opts.patientId, datetime: { gte, lt }, status: { not: "Cancelled" }, ...notThis },
      select: { datetime: true, serial: true, doctor: { select: { firstName: true, lastName: true } }, patient: { select: { name: true } } },
      orderBy: { datetime: "asc" },
      take: 3,
    }),
    prisma.appointment.findMany({
      where: {
        doctorId: opts.doctorId,
        datetime: { gte: new Date(opts.datetime.getTime() - near), lte: new Date(opts.datetime.getTime() + near) },
        status: { not: "Cancelled" },
        patientId: { not: opts.patientId },
        ...notThis,
      },
      select: { datetime: true, serial: true, patient: { select: { id: true, patientNo: true, name: true } } },
      orderBy: { datetime: "asc" },
      take: 3,
    }),
  ]);
  const name = (d: { firstName: string; lastName: string }) => `${d.firstName} ${d.lastName}`.trim();
  return [
    ...samePatient.map(
      (a) =>
        `${a.patient.name} is already booked on this day at ${at(a.datetime)} with ${name(a.doctor)}${a.serial ? ` (serial ${a.serial})` : ""}.`,
    ),
    ...sameSlot.map(
      (a) => `The doctor already has ${a.patient.name} (PIDN-${a.patient.patientNo}) at ${at(a.datetime)}${a.serial ? `, serial ${a.serial}` : ""}.`,
    ),
  ];
}
