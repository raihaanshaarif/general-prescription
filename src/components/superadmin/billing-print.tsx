import { rawPrisma } from "@/lib/db";

/** Header of a printed invoice or receipt: the platform's company details (Settings). */
export async function BillingLetterhead({ title, number }: { title: string; number: string }) {
  const s = await rawPrisma.platformSettings.findUnique({ where: { id: 1 } });
  return (
    <div className="flex items-start justify-between border-b-2 border-slate-800 pb-3">
      <div>
        <p className="text-xl font-bold">{s?.companyName || "Prescription Management Software"}</p>
        {s?.companyAddress && <p className="whitespace-pre-line text-[12px] text-slate-600">{s.companyAddress}</p>}
        <p className="text-[12px] text-slate-600">{[s?.companyPhone, s?.companyEmail].filter(Boolean).join(" · ")}</p>
      </div>
      <div className="text-right">
        <p className="text-lg font-bold">{title}</p>
        <p className="font-mono text-sm">{number}</p>
      </div>
    </div>
  );
}

export const taka = (n: number) => `৳${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
