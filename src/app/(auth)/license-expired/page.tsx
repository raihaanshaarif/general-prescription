import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { ShieldOff, Calendar } from "lucide-react";
import { checkLicense, readLicenseNoticeToken } from "@/lib/license-check";

/**
 * Shown when a clinic's license stops a sign-in. The login page passes a signed token naming the
 * clinic; without one (or an old one) the page gives the general message.
 */
export default async function LicenseExpiredPage(props: { searchParams: Promise<{ t?: string }> }) {
  const session = await auth();
  const user = session?.user as any;

  // Super admin can always bypass
  if (user?.userType === "superadmin") {
    redirect("/superadmin/overview");
  }

  const { t } = await props.searchParams;
  const licenseId = await readLicenseNoticeToken(t);
  const status = licenseId ? await checkLicense(licenseId) : null;
  const message =
    status?.message || "Your clinic's subscription is not active. Please contact the administrator.";

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-red-50/20 flex items-center justify-center p-6">
      <div className="max-w-md text-center">
        <div className="w-16 h-16 bg-red-100 rounded-xl flex items-center justify-center mx-auto mb-5">
          <ShieldOff size={28} className="text-red-500" />
        </div>
        <h1 className="text-xl font-semibold text-slate-800 mb-2">
          Application Unavailable
        </h1>
        <p className="text-sm text-slate-500 mb-6 leading-relaxed">
          {message}
        </p>
        {status?.expiryDate && (
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-slate-100 rounded-lg text-sm text-slate-600 mb-6">
            <Calendar size={14} />
            <span>
              Plan: <strong className="capitalize">{status.plan}</strong> ·
              Expires: {new Date(status.expiryDate).toLocaleDateString()}
            </span>
          </div>
        )}
        <div className="flex justify-center gap-3">
          <a href="/login" className="btn-secondary text-sm">
            Back to Login
          </a>
        </div>
      </div>
    </div>
  );
}
