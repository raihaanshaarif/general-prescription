import { normalizeInvestigations, pendingInvestigations } from "@/lib/investigations";

test("a dismissed order stops showing as pending, and the flag survives saving", () => {
  const earlier = { date: "2026-12-01", investigations: [{ name: "CBC" }, { name: "ECG" }] };
  expect(pendingInvestigations([earlier]).map((p) => p.name)).toEqual(["CBC", "ECG"]);

  const saved = normalizeInvestigations([{ name: "CBC", orderedOn: "2026-12-01", dismissed: true }]);
  expect(saved[0].dismissed).toBe(true);
  const later = { date: "2026-12-10", investigations: saved };
  expect(pendingInvestigations([later, earlier]).map((p) => p.name)).toEqual(["ECG"]);
});
