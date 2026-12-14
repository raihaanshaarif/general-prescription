import type { Metadata } from "next";
import { Inter, Noto_Sans_Bengali, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/toast";
import { ConfirmProvider } from "@/components/confirm-dialog";

const inter = Inter({ subsets: ["latin"] });
// Headings and big numbers
const display = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-display", display: "swap" });
// Bangla text (e.g. "খাবার পরে" on prescriptions) falls back to this instead of a tiny system font
// Not preloaded: most pages have no Bangla, and the browser fetches it when a Bangla character shows
const bengali = Noto_Sans_Bengali({ subsets: ["bengali"], display: "swap", preload: false });

export const metadata: Metadata = {
  title: "Prescription Management System",
  description: "Clinic and prescription management",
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
        {/* The session provider is in the (auth) and (dashboard) layouts: the dashboard's gets the
            session from the server, so its pages don't wait for one more request */}
        <ToastProvider>
          <ConfirmProvider>{children}</ConfirmProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
