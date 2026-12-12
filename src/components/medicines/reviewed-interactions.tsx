import { ShieldAlert } from "lucide-react";
import type { GuideInteraction } from "@/lib/drug-interactions-server";

/** The reviewed interactions of a medicine: the same rules the prescription screen alerts on. */
export function ReviewedInteractions({ items, name }: { items: GuideInteraction[]; name: string }) {
  if (!items.length) return null;
  const serious = items.filter((i) => i.severity === "serious").length;
  return (
    <details className="card" open={serious > 0}>
      <summary className="flex cursor-pointer flex-wrap items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
        <ShieldAlert size={16} className="text-rose-600" aria-hidden />
        Reviewed interactions of {name}
        <span className="text-[12px] font-normal text-slate-500">
          {serious > 0 ? `${serious} serious, ` : ""}
          {items.length - serious} caution. The prescription screen alerts on these.
        </span>
      </summary>
      <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
        {items.map((i, n) => (
          <li key={n} className="grid gap-x-4 gap-y-1 py-2.5 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
            <div>
              <span className={`mr-2 rounded px-1.5 py-px text-[10.5px] font-bold uppercase text-white ${i.severity === "serious" ? "bg-rose-600" : "bg-amber-500"}`}>{i.severity}</span>
              <span className="text-[13.5px] font-semibold text-slate-900 dark:text-slate-100">{i.with}</span>
              {i.examples.length > 0 && <p className="mt-0.5 text-[11.5px] text-slate-500">{i.examples.join(", ")}</p>}
            </div>
            <div className="text-[13px] leading-relaxed text-slate-700 dark:text-slate-200">
              <p>{i.effect}</p>
              <p className="mt-0.5">
                <span className="font-semibold">What to do: </span>
                {i.action}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </details>
  );
}
