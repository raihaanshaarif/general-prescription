import { isDataChange } from "@/components/live-refresh";

describe("which requests bring the screens up to date", () => {
  it("a successful save does", () => {
    expect(isDataChange("PUT", "/api/patients/20", true)).toBe(true);
    expect(isDataChange("post", "/api/appointments/3/payments", true)).toBe(true);
    expect(isDataChange("DELETE", "/api/expenses/4", true)).toBe(true);
  });
  it("reading data does not", () => {
    expect(isDataChange("GET", "/api/patients/20", true)).toBe(false);
  });
  it("a save that failed does not", () => {
    expect(isDataChange("PUT", "/api/patients/20", false)).toBe(false);
  });
  it("signing in and session checks do not", () => {
    expect(isDataChange("POST", "/api/auth/session", true)).toBe(false);
    expect(isDataChange("POST", "/dashboard/patients", true)).toBe(false);
  });
});
