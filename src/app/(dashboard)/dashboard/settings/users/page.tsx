import { redirect } from "next/navigation";

/** Doctors now live in the one Team list. */
export default function UsersSettingsPage() {
  redirect("/dashboard/hrm?role=doctor");
}
