import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { checkLicense } from "@/lib/license-check";
import { activeAnnouncements } from "@/lib/announcements";
import { AnnouncementBanner } from "@/components/announcement-banner";

// License gate for every /dashboard page. It runs here (Node, one direct DB read)
// instead of in middleware, which made an extra HTTP call to the app on every request.
export default async function LicenseGate({ children }: { children: React.ReactNode }) {
  const session = await auth();
  const user = session?.user as { userType?: string; licenseId?: number | null } | undefined;
  if (!user) redirect("/login");
  // The super admin manages licenses and has no clinic of their own, so no clinic screens
  if (user.userType === "superadmin") redirect("/superadmin/overview");
  const status = user.licenseId ? await checkLicense(user.licenseId) : null;
  // Support can open a suspended clinic too, to fix what is wrong
  const inSupport = !!(session?.user as { support?: unknown } | undefined)?.support;
  if (!status || (!status.active && !inSupport)) redirect("/license-expired");

  // Ending soon or in grace: a reminder on every page for admins, who deal with renewing.
  // (Support opening a locked or suspended clinic sees why it is locked.)
  const show = ((status.stage === "grace" || status.stage === "expiring") && user.userType === "admin") || (inSupport && !status.active);
  const announcements = await activeAnnouncements(user.licenseId!);
  return (
    <>
      <AnnouncementBanner items={announcements} />
      {show && (
        <div
          role="status"
          className={`no-print mb-4 rounded-md border px-4 py-2.5 text-[13px] ${
            !status.active || status.stage === "grace"
              ? "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
              : "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
          }`}
        >
          {status.message}
        </div>
      )}
      {children}
    </>
  );
}
