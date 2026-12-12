import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { canWriteClinical, isAdmin } from "@/lib/access";
import { AdjustmentBoard } from "@/components/ledger/adjustment-requests";

/** Discount, waiver and correction requests: what is waiting for an admin, and what was decided. */
export default async function AdjustmentsPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = session.user as any;
  if (!canWriteClinical(user)) redirect("/dashboard");
  const admin = isAdmin(user);

  return (
    <div className="space-y-4">
      <div className="page-header">
        <div>
          <h1 className="page-title">Bill adjustments</h1>
          <p className="page-subtitle">
            {admin
              ? "Discounts, waivers and corrections doctors have asked for. Approving one takes it off the bill. Your own are applied at once."
              : "Discounts, waivers and corrections you have asked for. An admin approves them. Ask for one from a patient's ledger."}
          </p>
        </div>
      </div>
      <AdjustmentBoard />
    </div>
  );
}
