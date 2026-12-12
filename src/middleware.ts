import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";
import { featureOfPath } from "@/lib/license-stage";
import { canUse, PAGE_AREA } from "@/lib/platform-roles";

export default auth(async (req) => {
  const isLoggedIn = !!req.auth;
  const isOnDashboard = req.nextUrl.pathname.startsWith("/dashboard");
  const isOnSuperAdmin = req.nextUrl.pathname.startsWith("/superadmin");
  const isOnLogin = req.nextUrl.pathname === "/login";
  const isOnSelectChamber = req.nextUrl.pathname === "/select-chamber";
  const isOnLicenseExpired = req.nextUrl.pathname === "/license-expired";
  const isOnApi = req.nextUrl.pathname.startsWith("/api");

  // API routes check auth themselves, but chamber-scoped data needs a chamber: a doctor or staff
  // member who hasn't picked one would otherwise be served every chamber's records.
  if (isOnApi) {
    const path = req.nextUrl.pathname;
    const userType = (req.auth?.user as any)?.userType;
    const needsChamber =
      isLoggedIn &&
      !path.startsWith("/api/auth") &&
      path !== "/api/license-status" &&
      !["admin", "superadmin"].includes(userType) &&
      !(req.auth?.user as any)?.activeChamberId;
    if (needsChamber) {
      return NextResponse.json({ error: "Select a chamber first" }, { status: 403 });
    }
    // An expired clinic in support view (or any session still open): refuse changes with a clear answer.
    // The database refuses them anyway.
    const u = req.auth?.user as any;
    // Support view only: say so, rather than the subscription message. Starting, changing and
    // leaving support itself is always allowed.
    if (isLoggedIn && u?.support && !u.support.canWrite && req.method !== "GET" && !path.startsWith("/api/auth") && !path.startsWith("/api/superadmin/support")) {
      return NextResponse.json({ error: "Support view is read-only. Allow changes first." }, { status: 403 });
    }
    if (isLoggedIn && u?.readOnly && req.method !== "GET" && !path.startsWith("/api/auth") && !path.startsWith("/api/account/")) {
      return NextResponse.json({ error: "This clinic's subscription has ended. Renew it to continue." }, { status: 403 });
    }
    // Super admin staff: changing the shared lists needs a role that includes them
    if (isLoggedIn && u?.userType === "superadmin" && path.startsWith("/api/settings/") && req.method !== "GET" && !canUse(u.platformRole, "lists")) {
      return NextResponse.json({ error: "Your role doesn't include the shared lists" }, { status: 403 });
    }
    const apiFeature = featureOfPath(path);
    if (isLoggedIn && apiFeature && Array.isArray(u?.features) && !u.features.includes(apiFeature)) {
      return NextResponse.json({ error: "Your package does not include this. Contact us to upgrade." }, { status: 403 });
    }
    // A user who must replace their password can read, but not change anything until they do.
    const mustChange = isLoggedIn && (req.auth?.user as any)?.mustChangePassword;
    if (mustChange && req.method !== "GET" && !path.startsWith("/api/auth") && !path.startsWith("/api/account/")) {
      return NextResponse.json({ error: "Change your password first" }, { status: 403 });
    }
    return NextResponse.next();
  }

  if (isOnLicenseExpired) {
    return NextResponse.next();
  }

  // Redirect to login if not authenticated
  if ((isOnDashboard || isOnSelectChamber || isOnSuperAdmin) && !isLoggedIn) {
    return NextResponse.redirect(new URL("/login", req.nextUrl));
  }

  // A signed-in user on the login page is sent on by the page itself, after the session has been
  // re-checked against the database. Middleware can't do that check (no database here), so a
  // session ended by a suspended license or a turned-off login would bounce between /login and
  // the page that sent it there.
  if (isOnLogin) {
    return NextResponse.next();
  }

  // Super admin always has access — skip license check
  if (isLoggedIn) {
    const userType = (req.auth?.user as any)?.userType;
    if (userType === "superadmin") {
      // Each super admin page belongs to an area; staff only reach the ones their role includes
      if (isOnSuperAdmin) {
        const page = Object.keys(PAGE_AREA)
          .filter((p) => req.nextUrl.pathname === p || req.nextUrl.pathname.startsWith(p + "/"))
          .sort((a, b) => b.length - a.length)[0];
        const role = (req.auth?.user as any)?.platformRole;
        if (page && !canUse(role, PAGE_AREA[page]) && req.nextUrl.pathname !== "/superadmin/overview") {
          return NextResponse.redirect(new URL("/superadmin/overview", req.nextUrl));
        }
      }
      const ownPasswordPage = "/superadmin/account/password";
      if ((req.auth?.user as any)?.mustChangePassword && isOnSuperAdmin && req.nextUrl.pathname !== ownPasswordPage) {
        return NextResponse.redirect(new URL(`${ownPasswordPage}?required=1`, req.nextUrl));
      }
      return NextResponse.next();
    }
  }

  if (isOnDashboard && isLoggedIn) {
    const pageFeature = featureOfPath(req.nextUrl.pathname);
    const features = (req.auth?.user as any)?.features;
    if (pageFeature && Array.isArray(features) && !features.includes(pageFeature)) {
      return NextResponse.redirect(new URL(`/dashboard?notInPackage=${pageFeature}`, req.nextUrl));
    }
    // Chamber check
    const activeChamber = (req.auth?.user as any)?.activeChamberId;
    const userType = (req.auth?.user as any)?.userType;
    if (!activeChamber && !["admin", "superadmin"].includes(userType)) {
      return NextResponse.redirect(new URL("/select-chamber", req.nextUrl));
    }
    const passwordPage = "/dashboard/account/password";
    if ((req.auth?.user as any)?.mustChangePassword && req.nextUrl.pathname !== passwordPage) {
      return NextResponse.redirect(new URL(`${passwordPage}?required=1`, req.nextUrl));
    }
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|images|uploads|manifest.json).*)"],
};
