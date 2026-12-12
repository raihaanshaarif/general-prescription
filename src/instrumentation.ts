/** Runs once when the server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // Every clinic is in Bangladesh, so the whole app runs on one clock: Asia/Dhaka unless
  // CLINIC_TIME_ZONE says otherwise.
  const { applyClinicTimeZone } = await import("@/lib/clinic-time");
  applyClinicTimeZone(process.env.CLINIC_TIME_ZONE);
}
