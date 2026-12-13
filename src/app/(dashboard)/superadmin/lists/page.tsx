"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { ListChecks } from "lucide-react";
import { PrescriptionDataShell } from "@/components/settings/prescription-data-shell";

/**
 * The lists every clinic's prescription editor offers: complaints, history, investigations,
 * diagnoses, treatments, dosages, meals, durations, medicines and default advice. Clinics read
 * them and add their own private medicines and advice; only the super admin changes these.
 */
export default function SharedListsPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const userType = (session?.user as { userType?: string } | undefined)?.userType;

  useEffect(() => {
    if (userType && userType !== "superadmin") router.push("/dashboard");
  }, [userType, router]);
  if (userType !== "superadmin") return null;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-primary-600 rounded-lg flex items-center justify-center">
          <ListChecks size={20} className="text-white" />
        </div>
        <div>
          <h1 className="page-title">Shared Lists</h1>
          <p className="text-sm text-slate-400 dark:text-slate-400">
            Shared by every clinic. Clinics can add their own private medicines and advice, and set their own investigation prices.
          </p>
        </div>
      </div>
      <PrescriptionDataShell mode="superadmin" />
    </div>
  );
}
