import { z } from "zod";
import { rawPrisma } from "@/lib/db";

const dateTime = z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Not a date");

export const announcementSchema = z
  .object({
    title: z.string().trim().min(2, "Write a title").max(200),
    body: z.string().trim().max(2000).nullable().optional(),
    level: z.enum(["info", "warning"]).default("info"),
    licenseIds: z.array(z.number().int().positive()).max(1000).default([]),
    startsAt: dateTime.optional(),
    endsAt: dateTime.nullable().optional(),
  })
  .refine((a) => !a.endsAt || !a.startsAt || Date.parse(a.endsAt) > Date.parse(a.startsAt), { message: "It ends before it starts", path: ["endsAt"] });

export const toAnnouncementData = (a: z.infer<typeof announcementSchema>) => ({
  title: a.title,
  body: a.body || null,
  level: a.level,
  licenseIds: a.licenseIds,
  startsAt: a.startsAt ? new Date(a.startsAt) : new Date(),
  endsAt: a.endsAt ? new Date(a.endsAt) : null,
});

/** What a clinic should see now: announcements for every clinic or for it, started and not ended. */
export function activeAnnouncements(licenseId: number) {
  const now = new Date();
  return rawPrisma.announcement.findMany({
    where: {
      startsAt: { lte: now },
      AND: [{ OR: [{ endsAt: null }, { endsAt: { gt: now } }] }, { OR: [{ licenseIds: { isEmpty: true } }, { licenseIds: { has: licenseId } }] }],
    },
    orderBy: { id: "desc" },
    take: 5,
    select: { id: true, title: true, body: true, level: true },
  });
}
