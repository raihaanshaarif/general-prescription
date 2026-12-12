"use client";

import { useRouter } from "next/navigation";

interface ClickableRowProps {
  href: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * A table row that navigates on click.
 * Wraps children in a <tr> that acts as a link.
 */
export function ClickableRow({ href, children, className = "" }: ClickableRowProps) {
  const router = useRouter();

  return (
    <tr
      onClick={() => router.push(href)}
      className={`cursor-pointer hover:bg-primary-50/40 transition-colors duration-100 ${className}`}
    >
      {children}
    </tr>
  );
}
