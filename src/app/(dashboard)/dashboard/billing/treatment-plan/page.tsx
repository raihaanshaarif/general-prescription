import { auth } from "@/lib/auth";
import { auditView } from "@/lib/access";
import { redirect } from "next/navigation";
import { BillList, type BillListSearch } from "@/components/billing/bill-list";

export default async function TreatmentPlanBillsPage(props: { searchParams: Promise<BillListSearch> }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  await auditView(session.user as any, "view /dashboard/billing/treatment-plan");
  return <BillList kind="treatment" path="/dashboard/billing/treatment-plan" title="Treatment Plan Bills" searchParams={await props.searchParams} />;
}
