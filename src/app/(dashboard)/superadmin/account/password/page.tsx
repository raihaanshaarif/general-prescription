import { ChangePasswordForm } from "@/components/account/change-password-form";

// The super admin's own password. Everything under /dashboard is closed to the super admin, so
// the clinic users' page at /dashboard/account/password can't serve it.
export default function SuperAdminChangePasswordPage() {
  return <ChangePasswordForm />;
}
