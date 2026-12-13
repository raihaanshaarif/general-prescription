/**
 * Age as printed for a baby: in months under 2 years, in days under a month, so a 5-month-old
 * does not print as "0 Y". Null from 2 years on, where whole years are used.
 */
export function infantAge(dob: Date, now: Date = new Date()): string | null {
  if (dob > now) return null;
  let months = (now.getFullYear() - dob.getFullYear()) * 12 + (now.getMonth() - dob.getMonth());
  if (now.getDate() < dob.getDate()) months -= 1;
  if (months >= 24) return null;
  if (months >= 1) return `${months} M`;
  const days = Math.floor((now.getTime() - dob.getTime()) / 86_400_000);
  return `${days} D`;
}
