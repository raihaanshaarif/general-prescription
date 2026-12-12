import { prisma, rawPrisma, currentLicenseId, forgetClinicState } from "./db";
import { licenseStage, type LicenseStage } from "./license-stage";

export interface LicenseStatus {
  /** Users may sign in and work: not suspended, and not past the grace days */
  active: boolean;
  /** The subscription's end date has passed (in grace, or locked) */
  expired: boolean;
  /** Kept for callers: no stage is read-only any more (after grace the clinic is locked) */
  readOnly: boolean;
  stage: LicenseStage;
  message: string;
  plan: string;
  expiryDate: Date | null;
  daysRemaining: number | null;
  graceEnds: Date | null;
}

type LicenseRow = {
  isActive: boolean;
  plan: string;
  expiryDate: Date | null;
  disabledMessage: string | null;
};

const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** A license's state from its row: active, ending soon, in grace, expired (locked), or suspended. */
export function describeLicense(license: LicenseRow | null, graceDays = 7): LicenseStatus {
  if (!license) {
    return {
      active: false,
      expired: false,
      readOnly: false,
      stage: "suspended",
      message: "This clinic's account was not found. Please contact the administrator.",
      plan: "",
      expiryDate: null,
      daysRemaining: null,
      graceEnds: null,
    };
  }
  const { stage, daysLeft, graceEnds } = licenseStage(license, graceDays);
  const expiry = license.expiryDate ? new Date(license.expiryDate) : null;
  const message =
    stage === "suspended"
      ? license.disabledMessage || "This clinic's account has been suspended. Please contact the administrator."
      : stage === "expired"
      ? `Your subscription ended on ${day(expiry!)} and the grace period is over. Please contact us to renew; all your records are kept.`
      : stage === "grace"
      ? `Your subscription ended on ${day(expiry!)}. Renew by ${day(graceEnds!)}, or the clinic will be locked until it is renewed.`
      : stage === "expiring"
      ? `Your subscription ends on ${day(expiry!)} (${daysLeft} day${daysLeft === 1 ? "" : "s"} left). Contact us to renew.`
      : "";
  return {
    active: stage !== "suspended" && stage !== "expired",
    expired: stage === "grace" || stage === "expired",
    readOnly: false,
    stage,
    message,
    plan: license.plan,
    expiryDate: expiry,
    daysRemaining: daysLeft,
    graceEnds,
  };
}

export async function graceDays(): Promise<number> {
  return (await rawPrisma.platformSettings.findUnique({ where: { id: 1 }, select: { graceDays: true } }))?.graceDays ?? 7;
}

/** Whether a clinic's license is valid, with what to tell its users. */
export async function checkLicense(licenseId: number): Promise<LicenseStatus> {
  const [license, grace] = await Promise.all([rawPrisma.license.findUnique({ where: { id: licenseId } }), graceDays()]);
  return describeLicense(license, grace);
}

// The session check asks on every request, so each clinic's answer is kept for a few seconds.
// The super admin's own changes clear it at once (clearLicenseCache).
const CACHE_MS = 15_000;
type Access = { active: boolean; readOnly: boolean; features: string[] | null };
const cached = new Map<number, Access & { at: number }>();

/** What a clinic's users may do now: sign in, change things, and which features (null = all). */
export async function clinicAccess(licenseId: number | null | undefined): Promise<Access> {
  if (!licenseId) return { active: false, readOnly: false, features: [] };
  const hit = cached.get(licenseId);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit;
  const t = await clinicTerms(licenseId);
  const access = { active: t.status.active, readOnly: t.status.readOnly, features: t.allFeatures ? null : t.features };
  cached.set(licenseId, { ...access, at: Date.now() });
  return access;
}

/**
 * Whether a clinic's users may sign in and use the app right now: not suspended, and not past
 * its grace days. Sessions already open end on their next request.
 */
export async function isLicenseActive(licenseId: number | null | undefined): Promise<boolean> {
  return (await clinicAccess(licenseId)).active;
}

export function clearLicenseCache(licenseId?: number) {
  if (licenseId === undefined) cached.clear();
  else cached.delete(licenseId);
  forgetClinicState(licenseId);
}

/** A clinic's package terms: features and stage, for the menu, page guards and banners. */
export async function clinicTerms(licenseId: number) {
  const [license, grace] = await Promise.all([
    rawPrisma.license.findUnique({ where: { id: licenseId } }),
    graceDays(),
  ]);
  const status = describeLicense(license, grace);
  return {
    status,
    allFeatures: license?.allFeatures ?? true,
    features: license?.features ?? [],
    plan: license?.plan ?? "",
  };
}

/**
 * Why the signed-in user's clinic may not add one more chamber, active user or patient, or null
 * when it may. Nothing is removed when a limit is lowered; only new ones are refused.
 */
export async function licenseLimitProblem(kind: "chambers" | "users" | "patients"): Promise<string | null> {
  const licenseId = await currentLicenseId();
  const license = await rawPrisma.license.findUnique({
    where: { id: licenseId },
    select: { maxChambers: true, maxUsers: true, maxPatients: true },
  });
  // Counts below are limited to this clinic by the database client
  if (kind === "chambers") {
    const max = license?.maxChambers;
    if (!max) return null;
    const used = await prisma.chamber.count();
    return used >= max ? `Your plan allows ${max} chamber${max === 1 ? "" : "s"}. Contact us to raise the limit.` : null;
  }
  if (kind === "patients") {
    const max = license?.maxPatients;
    if (!max) return null;
    // Every patient record counts, removed ones too: they are kept, and can be restored
    const used = await prisma.patient.count();
    return used >= max ? `Your plan allows ${max} patients. Contact us to upgrade.` : null;
  }
  const max = license?.maxUsers;
  if (!max) return null;
  // Active logins count; turned-off logins do not.
  const used = await prisma.user.count({ where: { status: "active" } });
  return used >= max ? `Your plan allows ${max} active user${max === 1 ? "" : "s"}. Turn off a login or contact us to raise the limit.` : null;
}

// ---------------------------------------------------------------- "subscription not active" page

const NOTICE_MINUTES = 30;
const noticeSecret = () => process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || "";

// Web Crypto: available on the Node and edge runtimes alike (auth.ts, which uses this, also loads in middleware)
async function sign(payload: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(noticeSecret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`license-notice:${payload}`)));
  return btoa(String.fromCharCode(...mac)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Compares in time that doesn't depend on where the strings differ. */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * A short-lived token naming the clinic whose license stopped a sign-in, so the notice page can
 * show that clinic's message. It is signed, so nobody can look up another clinic's status by
 * changing a number in the address.
 */
export async function licenseNoticeToken(licenseId: number): Promise<string> {
  const payload = `${licenseId}.${Date.now() + NOTICE_MINUTES * 60_000}`;
  return `${payload}.${await sign(payload)}`;
}

/** The clinic a notice token names, or null when it is forged, malformed or old. */
export async function readLicenseNoticeToken(token: string | undefined | null): Promise<number | null> {
  if (!token || !noticeSecret()) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [id, expires, mac] = parts;
  if (!sameText(mac, await sign(`${id}.${expires}`))) return null;
  if (Number(expires) < Date.now()) return null;
  const licenseId = Number(id);
  return Number.isInteger(licenseId) && licenseId > 0 ? licenseId : null;
}
