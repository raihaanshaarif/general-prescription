import type { Metadata } from "next";
import { Inter, Noto_Sans_Bengali, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/components/providers/auth-provider";
import { ToastProvider } from "@/components/toast";
import { ConfirmProvider } from "@/components/confirm-dialog";

const inter = Inter({ subsets: ["latin"] });
// Headings and big numbers
const display = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-display", display: "swap" });
// Bangla text (e.g. "খাবার পরে" on prescriptions) falls back to this instead of a tiny system font
const bengali = Noto_Sans_Bengali({ subsets: ["bengali"], display: "swap" });

export const metadata: Metadata = {
  title: "e-Prescription Dental Clinic",
  description: "Complete dental clinic management solution",
  manifest: "/manifest.json",
  icons: {
    icon: "/favicon.ico",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={display.variable}>
      <body style={{ fontFamily: `${inter.style.fontFamily}, ${bengali.style.fontFamily}, sans-serif` }}>
        <AuthProvider>
          <ToastProvider>
            <ConfirmProvider>{children}</ConfirmProvider>
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
