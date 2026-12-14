"use client";

import type { Session } from "next-auth";
import { SessionProvider } from "next-auth/react";

/** Pass the server's session where there is one, so useSession() is ready on the first render. */
export function AuthProvider({ children, session }: { children: React.ReactNode; session?: Session | null }) {
  return <SessionProvider session={session}>{children}</SessionProvider>;
}
