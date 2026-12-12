import { childDose, childDoseText, strengthOf } from "@/lib/child-dose";
import { bmi } from "@/lib/prescription-extras";

test("a child's dose follows weight, mg/kg and the syrup's strength", () => {
  expect(strengthOf("Napa 120mg/5ml Suspension")).toEqual({ mgPerMl: 24 });
  expect(strengthOf("Napa 500 mg Tablet")).toEqual({ mgPerUnit: 500 });
  expect(strengthOf("Saline")).toBeNull();

  // 12 kg at 15 mg/kg a dose = 180 mg = 7.5 ml of 120mg/5ml
  const perDose = childDose({ kg: 12, mgPerKg: 15, basis: "dose", timesPerDay: 4, name: "Napa 120mg/5ml Suspension" });
  expect(perDose).toEqual({ mgPerDose: 180, ml: 7.5 });
  expect(childDoseText(perDose!, 4, "en")).toBe("7.5 ml × 4 times daily");

  // 10 kg at 8 mg/kg a day in 2 doses = 40 mg = 2 ml of 100mg/5ml
  expect(childDose({ kg: 10, mgPerKg: 8, basis: "day", timesPerDay: 2, name: "3-C 100mg/5ml Powder for Suspension" })).toEqual({ mgPerDose: 40, ml: 2 });
  // No liquid strength in the name: mg only
  expect(childDose({ kg: 10, mgPerKg: 10, basis: "dose", timesPerDay: 3, name: "Some Syrup" })).toEqual({ mgPerDose: 100, ml: null });
  expect(childDose({ kg: 0, mgPerKg: 10, basis: "dose", timesPerDay: 3, name: "x" })).toBeNull();
});

test("BMI comes from weight and height", () => {
  expect(bmi("70", "175")).toEqual({ value: "22.9", label: "normal" });
  expect(bmi("95", "170")?.label).toBe("obese");
  expect(bmi("70", "")).toBeNull();
  expect(bmi("70", "17")).toBeNull();
});
