/** A doctor's signature is stored as a small PNG data URL. The settings page shrinks the upload first. */
export const SIGNATURE_MAX_CHARS = 200_000;

export function isSignature(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length <= SIGNATURE_MAX_CHARS &&
    /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(value)
  );
}
