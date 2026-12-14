import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { cache } from "react";
import { rateLimit, isRateLimited, getClientIP } from "@/lib/rate-limit";
import { passwordProblem } from "@/lib/password-policy";
import { activeSupport, asSupport } from "@/lib/support";
import { verifyTotp } from "@/lib/totp";

type RawPrisma = typeof import("@/lib/db")["rawPrisma"];
let rawPrismaPromise: Promise<RawPrisma> | null = null;
async function getRawPrisma(): Promise<RawPrisma> {
  if (!rawPrismaPromise) rawPrismaPromise = import("@/lib/db").then((m) => m.rawPrisma);
  return rawPrismaPromise;
}

// Loaded on first use too: license-check reads the database, and this file also runs in edge middleware.
const clinicAccess = async (licenseId: number | null | undefined) => (await import("@/lib/license-check")).clinicAccess(licenseId);
const isLicenseActive = async (licenseId: number | null | undefined) => (await import("@/lib/license-check")).isLicenseActive(licenseId);
const licenseNoticeToken = async (licenseId: number) => (await import("@/lib/license-check")).licenseNoticeToken(licenseId);

/**
 * The fields the session re-check reads. One page render asks for the session several times
 * (layouts, the page, helpers): cache() makes them share one lookup per request. Outside a render
 * (route handlers, middleware) cache() just calls through.
 */
const sessionUser = cache(async (id: number) =>
  (await getRawPrisma()).user.findUnique({
    where: { id },
    select: { status: true, userType: true, licenseId: true, doctorId: true, sessionsValidAfter: true, mustChangePassword: true, practicesAsDoctor: true, platformRole: true },
  })
);

/** The chamber with this id, if the user in the token may work there (admins: any chamber of their clinic). */
async function findAllowedChamber(token: Record<string, unknown>, chamberId: number) {
  const rawPrisma = await getRawPrisma();
  if (!Number.isInteger(chamberId)) return null;
  const licenseId = Number(token.licenseId);
  if (!Number.isInteger(licenseId)) return null;
  const userType = String(token.userType);
  if (userType === "admin") {
    return rawPrisma.chamber.findFirst({ where: { id: chamberId, licenseId }, select: { id: true, name: true } });
  }
  // Doctors and staff work in the chambers they are assigned to.
  const userId = Number(token.id);
  if (!Number.isInteger(userId)) return null;
  const select = { chamber: { select: { id: true, name: true } } };
  const link =
    userType === "doctor"
      ? await rawPrisma.doctorChamber.findUnique({ where: { doctorId_chamberId: { doctorId: userId, chamberId } }, select })
      : await rawPrisma.staffChamber.findUnique({ where: { staffId_chamberId: { staffId: userId, chamberId } }, select });
  return link?.chamber ?? null;
}

/**
 * A failed sign-in with a reason the login page can show. "disabled" and "license:<token>" are
 * only given when the password was right, so they never tell a stranger which usernames exist.
 */
class LoginRefused extends CredentialsSignin {
  constructor(code: "too-many" | "disabled" | "code-needed" | "code-wrong" | `license:${string}`) {
    super();
    this.code = code;
  }
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        username: { label: "Username", type: "text" },
        password: { label: "Password", type: "password" },
        code: { label: "Authenticator code", type: "text" },
      },
      async authorize(credentials, request) {
        if (!credentials?.username || !credentials?.password) {
          return null;
        }
        const username = String(credentials.username);
        const ip = getClientIP(request.headers);
        const failKey = `login-fail:${username}`;
        const knownIpKey = `login-ok:${username}:${ip}`;

        // 5 attempts per minute per username+IP. After 10 failures in 15 minutes the account is
        // locked, except from IPs this user logged in from successfully in the last 30 days, so an
        // attacker guessing passwords can't lock the real user out of their own clinic computer.
        const { allowed } = await rateLimit(`login:${username}:${ip}`, { windowMs: 60_000, maxRequests: 5 });
        if (!allowed) throw new LoginRefused("too-many");
        if ((await isRateLimited(failKey, 10)) && !(await isRateLimited(knownIpKey, 1))) {
          throw new LoginRefused("too-many");
        }

        const rawPrisma = await getRawPrisma();
        const user = await rawPrisma.user.findUnique({ where: { username } });
        const passwordOk = !!user && (await bcrypt.compare(String(credentials.password), user.password));

        if (!passwordOk || !user) {
          await rateLimit(failKey, { windowMs: 15 * 60_000, maxRequests: 10 });
          return null;
        }
        // The hidden Support login of a clinic is only reached through the super admin's support access
        if (user.isSupport) return null;
        if (user.status !== "active") throw new LoginRefused("disabled");
        // Two-factor: the password was right; now the authenticator app's code
        if (user.totpEnabled && user.totpSecret) {
          const code = String(credentials.code ?? "").trim();
          if (!code) throw new LoginRefused("code-needed");
          if (!(await verifyTotp(user.totpSecret, code))) {
            await rateLimit(failKey, { windowMs: 15 * 60_000, maxRequests: 10 });
            throw new LoginRefused("code-wrong");
          }
        }
        // A suspended or expired license keeps every clinic login out; the super admin still gets in to fix it.
        if (user.userType !== "superadmin" && !(await isLicenseActive(user.licenseId))) {
          throw new LoginRefused(`license:${await licenseNoticeToken(user.licenseId ?? 0)}`);
        }

        await rateLimit(knownIpKey, { windowMs: 30 * 24 * 60 * 60_000, maxRequests: Number.MAX_SAFE_INTEGER });

        // Update login info
        const now = new Date().toISOString();
        await rawPrisma.user.update({
          where: { id: user.id },
          data: {
            lastLogin: user.currentLogin,
            currentLogin: now,
            // Passwords set before the current rules must be replaced at this login.
            ...(passwordProblem(String(credentials.password), user.username) && { mustChangePassword: true }),
          },
        });

        return {
          id: String(user.id),
          name: `${user.firstName} ${user.lastName}`,
          email: user.email,
          image: user.picture,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session: updateData }) {
      if (user) {
        const rawPrisma = await getRawPrisma();
        const dbUser = await rawPrisma.user.findUnique({
          where: { id: parseInt(user.id as string) },
        });
        if (dbUser) {
          token.id = dbUser.id;
          // The clinic this login belongs to; every query on clinic data is limited to it
          token.licenseId = dbUser.licenseId;
          token.userType = dbUser.userType;
          token.firstName = dbUser.firstName;
          token.lastName = dbUser.lastName;
          token.picture = dbUser.picture;
          token.doctorId = dbUser.doctorId;
          token.practicesAsDoctor = dbUser.practicesAsDoctor;
          token.subscriptionPlan = dbUser.subscriptionPlan;
          token.activeChamberId = null;
          token.activeChamberName = null;
          token.loginAt = Date.now();
          token.mustChangePassword = dbUser.mustChangePassword;
          token.platformRole = dbUser.platformRole;
          if (dbUser.licenseId && dbUser.userType !== "superadmin") {
            const access = await clinicAccess(dbUser.licenseId);
            token.readOnly = access.readOnly;
            token.features = access.features;
          }
        }
      } else if (token.id && process.env.NEXT_RUNTIME !== "edge") {
        // Re-check on every server request (Prisma can't run in edge middleware) so a
        // deactivated user or a changed role takes effect immediately, not when the token expires.
        const dbUser = await sessionUser(Number(token.id));
        if (!dbUser || dbUser.status !== "active") return null;
        // Password changed or "sign out everywhere" since this session began
        if (dbUser.sessionsValidAfter && Number(token.loginAt ?? 0) < dbUser.sessionsValidAfter.getTime()) return null;
        // License suspended or expired since this session began: end it, so every page and API call is refused
        if (dbUser.userType === "superadmin") {
          // Working inside a clinic for support: only while the session is open and theirs
          const support = token.supportSessionId ? await activeSupport(Number(token.supportSessionId), Number(token.id)) : null;
          token.support = support;
          if (!support) token.supportSessionId = null;
          if (support) {
            const access = await clinicAccess(support.licenseId);
            token.readOnly = !support.canWrite || access.readOnly;
            token.features = access.features;
          } else {
            token.readOnly = false;
            token.features = null;
          }
        } else {
          const access = await clinicAccess(dbUser.licenseId);
          if (!access.active) return null;
          // For the menu and middleware; the database itself refuses a read-only clinic's changes
          token.readOnly = access.readOnly;
          token.features = access.features;
        }
        token.licenseId = dbUser.licenseId;
        token.mustChangePassword = dbUser.mustChangePassword;
        token.platformRole = dbUser.platformRole;
        token.userType = dbUser.userType;
        token.doctorId = dbUser.doctorId;
        token.practicesAsDoctor = dbUser.practicesAsDoctor;
      }

      // Handle session update (e.g., when chamber is selected/switched)
      if (trigger === "update" && updateData) {
        if (updateData.supportSessionId !== undefined && process.env.NEXT_RUNTIME !== "edge") {
          // Starting or leaving support: accepted only for a session this super admin opened
          const id = updateData.supportSessionId === null ? null : Number(updateData.supportSessionId);
          const support = id && token.userType === "superadmin" ? await activeSupport(id, Number(token.id)) : null;
          token.supportSessionId = support?.sessionId ?? null;
          token.support = support;
          if (support) {
            const access = await clinicAccess(support.licenseId);
            token.readOnly = !support.canWrite || access.readOnly;
            token.features = access.features;
          } else {
            token.readOnly = false;
            token.features = null;
          }
        }
        if (updateData.activeChamberId !== undefined) {
          // The client asks for a chamber; only accept one this user is assigned to, and take
          // its name from the database rather than from the request.
          const chamber =
            process.env.NEXT_RUNTIME === "edge" || updateData.activeChamberId === null
              ? null
              : await findAllowedChamber(token, Number(updateData.activeChamberId));
          token.activeChamberId = chamber?.id ?? null;
          token.activeChamberName = chamber?.name ?? null;
        }
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id = token.id;
        (session.user as any).licenseId = token.licenseId ?? null;
        (session.user as any).userType = token.userType;
        (session.user as any).firstName = token.firstName;
        (session.user as any).lastName = token.lastName;
        (session.user as any).picture = token.picture;
        (session.user as any).doctorId = token.doctorId;
        (session.user as any).practicesAsDoctor = !!token.practicesAsDoctor;
        (session.user as any).subscriptionPlan = token.subscriptionPlan;
        (session.user as any).activeChamberId = token.activeChamberId || null;
        (session.user as any).activeChamberName = token.activeChamberName || null;
        (session.user as any).mustChangePassword = !!token.mustChangePassword;
        (session.user as any).readOnly = !!token.readOnly;
        (session.user as any).platformRole = (token.platformRole as string | null | undefined) ?? null;
        (session.user as any).features = (token.features as string[] | null | undefined) ?? null;
        // Inside a clinic for support: the app sees the clinic's hidden Support admin
        asSupport(session.user as unknown as Record<string, unknown>, token as { userType?: unknown; id?: unknown; support?: unknown });
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 8 * 60 * 60, // one clinic shift
  },
});
