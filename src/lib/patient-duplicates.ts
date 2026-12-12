import { currentLicenseId, rawPrisma } from "@/lib/db";

/**
 * One phone number can belong to several patients (a family shares a phone). Registration shows
 * who already has the number, and refuses a second patient with the same name on the same number,
 * which is almost always the same person entered twice.
 */

/** The part of a phone number that identifies it: its last 10 digits, so 01711..., +8801711... and 8801711... match. */
export function phoneKey(phone: string | null | undefined): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits.length >= 6 ? digits.slice(-10) : null;
}

/** Names compared without regard to capitals, extra spaces or dots ("Md. Rahim" is "md rahim"). */
export const nameKey = (name: string) => name.toLowerCase().replace(/[.\s]+/g, " ").trim();

export type PhoneMatch = { id: number; patientNo: number; name: string; gender: string | null; age: number | null; phone: string | null };

/** The clinic's patients with this phone number (never removed patients), oldest first. */
export async function patientsWithPhone(phone: string | null | undefined): Promise<PhoneMatch[]> {
  const key = phoneKey(phone);
  if (!key) return [];
  // Raw SQL, to compare digits only whatever way the number was typed: limited to the clinic by hand
  const licenseId = await currentLicenseId();
  return rawPrisma.$queryRaw<PhoneMatch[]>`
    SELECT "id", "patient_no" AS "patientNo", "name", "gender", "age_years" AS "age", "phone"
    FROM "patients"
    WHERE "license_id" = ${licenseId} AND "deleted_at" IS NULL AND "phone" IS NOT NULL
      AND right(regexp_replace("phone", '\\D', '', 'g'), 10) = ${key}
    ORDER BY "id" ASC LIMIT 20`;
}
