import { AuthProvider } from "@/components/providers/auth-provider";

// Login and chamber choice stay static: the session is fetched in the browser here
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AuthProvider>{children}</AuthProvider>;
}
