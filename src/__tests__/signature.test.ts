import { isSignature, SIGNATURE_MAX_CHARS } from "@/lib/signature";

test("only a small PNG data URL is accepted as a signature", () => {
  expect(isSignature("data:image/png;base64,iVBORw0KGgo=")).toBe(true);
  expect(isSignature("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
  expect(isSignature('data:image/png;base64,AAAA" onerror="x')).toBe(false);
  expect(isSignature("https://example.com/sig.png")).toBe(false);
  expect(isSignature("data:image/png;base64," + "A".repeat(SIGNATURE_MAX_CHARS))).toBe(false);
});
