import { infantAge } from "@/lib/patient-age";

describe("infantAge", () => {
  const now = new Date("2026-12-14T10:00:00");
  it("gives days under a month", () => expect(infantAge(new Date("2026-12-02"), now)).toBe("12 D"));
  it("gives months under 2 years", () => expect(infantAge(new Date("2026-07-10"), now)).toBe("5 M"));
  it("does not count a month that has not finished", () => expect(infantAge(new Date("2026-07-20"), now)).toBe("4 M"));
  it("gives months near 2 years", () => expect(infantAge(new Date("2025-01-15"), now)).toBe("22 M"));
  it("is null from 2 years", () => expect(infantAge(new Date("2024-12-14"), now)).toBeNull());
  it("is null for a birth date in the future", () => expect(infantAge(new Date("2027-01-01"), now)).toBeNull());
});
