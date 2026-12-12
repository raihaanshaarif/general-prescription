import type { Metadata } from "next";
import { openShare, loadPaper, SHARE_DAYS } from "@/lib/rx-share";
import { formatDate } from "@/lib/utils";
import { isLicenseActive } from "@/lib/license-check";
import { withLicense } from "@/lib/db";
import { SharedPrescription } from "./shared-prescription";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Prescription", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** What a patient sees when they open the link sent to them on WhatsApp. No sign-in. */
export default async function SharedPrescriptionPage(props: { params: Promise<{ token: string }> }) {
  const { token } = await props.params;
  const found = await openShare(token);
  // While the clinic's license is suspended or expired its shared links show nothing either
  const share = found && (await isLicenseActive(found.licenseId)) ? found : null;
  // The prescription is read as that clinic's, the only clinic the link can open
  const paper = share ? await withLicense(share.licenseId, () => loadPaper(share.appointmentId)) : null;
  if (!paper) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-center">
        <div className="max-w-sm">
          <h1 className="text-lg font-semibold text-slate-900">This link no longer works</h1>
          <p className="mt-2 text-sm text-slate-600">Links to a prescription last {SHARE_DAYS} days. Ask the clinic to send it again.</p>
        </div>
      </main>
    );
  }
  return <SharedPrescription paper={paper} expiresOn={formatDate(share!.expiresAt)} />;
}
