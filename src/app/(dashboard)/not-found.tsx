import Link from "next/link";
import { SearchX } from "lucide-react";

export default function DashboardNotFound() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="card max-w-md px-8 py-10 text-center">
        <span className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-primary-50 text-primary-700 dark:bg-primary-500/10 dark:text-primary-300">
          <SearchX size={20} aria-hidden />
        </span>
        <h1 className="card-title">Not found</h1>
        <p className="card-subtitle mt-1.5">
          This record does not exist, or it belongs to another clinic or chamber.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href="/dashboard/patients" className="btn-secondary btn-sm">
            Patient list
          </Link>
          <Link href="/dashboard" className="btn-primary btn-sm">
            Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
