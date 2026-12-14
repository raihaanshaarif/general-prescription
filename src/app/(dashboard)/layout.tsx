import { auth } from "@/lib/auth";
import { AuthProvider } from "@/components/providers/auth-provider";
import { DashboardShell } from "./dashboard-shell";

/**
 * The session is read here on the server and handed to the client, so signed-in pages render at
 * once. Without it every full page load showed a spinner until the browser had fetched the session.
 */
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  return (
    <AuthProvider session={session}>
      <DashboardShell>{children}</DashboardShell>
    </AuthProvider>
  );
}
