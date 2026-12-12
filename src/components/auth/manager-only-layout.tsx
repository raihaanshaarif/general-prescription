import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isClinicManager } from "@/lib/access";

// Server-side guard for sections the sidebar only shows to admins and doctors.
// Hiding the menu item alone does not stop staff from typing the URL.
export default async function ManagerOnlyLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (!isClinicManager(session.user as any)) redirect("/dashboard");
  return children;
}
