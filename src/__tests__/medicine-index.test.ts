import { pack, searchIndex, unpack } from "@/lib/medicine-index";

const row = (id: number, fullName: string, dosageForm: string) => ({ id, fullName, genericName: "Paracetamol", strength: "", dosageForm, manufacturer: "Beximco" });

describe("searchIndex", () => {
  const index = unpack(
    pack(1, [
      row(1, "Napa 10mg/ml IV Infusion", "IV Infusion"),
      row(2, "Napa 125mg Suppository", "Suppository"),
      row(3, "Napa 500mg Tablet", "Tablet"),
      row(4, "Napa Extend 665mg Tablet", "Tablet"),
      row(5, "Ace 500mg Tablet", "Tablet"),
    ])
  );

  it("lists tablets and capsules before other forms of the same name", () => {
    expect(searchIndex(index, "napa").map((r) => r.id)).toEqual([3, 4, 1, 2]);
  });

  it("still puts names that start with the word before generic matches", () => {
    expect(searchIndex(index, "napa")[0].fullName.startsWith("Napa")).toBe(true);
    expect(searchIndex(index, "paracetamol").map((r) => r.id)).toEqual([5, 3, 4, 1, 2]);
  });
});
