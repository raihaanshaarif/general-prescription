import { auth } from "@/lib/auth";
import { auditView } from "@/lib/access";
import { redirect } from "next/navigation";
import { BillList, type BillListSearch } from "@/components/billing/bill-list";

export default async function InvestigationBillsPage(props: { searchParams: Promise<BillListSearch> }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  await auditView(session.user as any, "view /dashboard/billing/investigation");
  return <BillList kind="investigation" path="/dashboard/billing/investigation" title="Investigation Bills" searchParams={await props.searchParams} />;
}
