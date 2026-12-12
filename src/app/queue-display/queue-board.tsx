"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Maximize2 } from "lucide-react";

type Entry = { serial: number | null; name: string; arrived?: boolean };
export type QueueDoctor = { id: number; name: string; designation: string; now: Entry[]; next: Entry[]; done: number };

/** Large, high-contrast board that refreshes itself every 15 seconds. */
export function QueueBoard({ clinic, chamber, doctors }: { clinic: string; chamber: string; doctors: QueueDoctor[] }) {
  const router = useRouter();
  const [clock, setClock] = useState("");

  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", hour12: true }));
    tick();
    const t = setInterval(tick, 10_000);
    const r = setInterval(() => router.refresh(), 15_000);
    return () => {
      clearInterval(t);
      clearInterval(r);
    };
  }, [router]);

  const cols = doctors.length >= 3 ? "lg:grid-cols-3" : doctors.length === 2 ? "lg:grid-cols-2" : "";

  return (
    <div className="flex min-h-screen flex-col bg-[linear-gradient(150deg,#0d5f5c_0%,#082a2e_55%,#051c1f_100%)] p-6 text-white lg:p-10">
      <header className="mb-6 flex items-end justify-between gap-4">
        <div>
          <p className="font-display text-3xl font-bold tracking-tight lg:text-4xl">{clinic}</p>
          {chamber && <p className="mt-1 text-lg text-primary-200">{chamber}</p>}
        </div>
        <div className="flex items-center gap-4">
          <p className="font-display text-4xl font-bold tabular-nums lg:text-5xl">{clock}</p>
          <button
            type="button"
            onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}
            className="rounded-md p-2 text-primary-200 hover:bg-white/10"
            aria-label="Full screen"
            title="Full screen"
          >
            <Maximize2 size={22} />
          </button>
        </div>
      </header>

      {doctors.length === 0 ? (
        <div className="flex flex-1 items-center justify-center text-2xl text-primary-200">No appointments today</div>
      ) : (
        <div className={`grid flex-1 gap-6 ${cols}`}>
          {doctors.map((d) => (
            <section key={d.id} className="flex flex-col rounded-2xl bg-white/[0.06] p-6 ring-1 ring-white/10">
              <h2 className="font-display text-2xl font-bold lg:text-3xl">{d.name}</h2>
              {d.designation && <p className="text-primary-200">{d.designation}</p>}

              <p className="mt-6 text-sm font-semibold uppercase tracking-[0.2em] text-primary-200">Now with the doctor</p>
              {d.now.length === 0 ? (
                <p className="mt-2 text-2xl text-white/50">-</p>
              ) : (
                d.now.map((e, i) => (
                  <div key={i} className="mt-2 flex items-baseline gap-4">
                    <span className="font-display text-7xl font-bold tabular-nums text-amber-300 lg:text-8xl">{e.serial ?? "-"}</span>
                    <span className="text-3xl font-semibold">{e.name}</span>
                  </div>
                ))
              )}

              <p className="mt-8 text-sm font-semibold uppercase tracking-[0.2em] text-primary-200">Next</p>
              {d.next.length === 0 ? (
                <p className="mt-2 text-xl text-white/50">Nobody waiting</p>
              ) : (
                <ol className="mt-2 space-y-2">
                  {d.next.slice(0, 6).map((e, i) => (
                    <li key={i} className={`flex items-baseline gap-4 rounded-lg px-3 py-2 ${i === 0 ? "bg-white/10" : ""}`}>
                      <span className="w-14 font-display text-3xl font-bold tabular-nums">{e.serial ?? "-"}</span>
                      <span className="text-2xl">{e.name}</span>
                      {!e.arrived && <span className="ml-auto text-sm text-white/50">not arrived</span>}
                    </li>
                  ))}
                  {d.next.length > 6 && <li className="px-3 text-lg text-white/60">and {d.next.length - 6} more</li>}
                </ol>
              )}
              <p className="mt-auto pt-6 text-sm text-white/50">{d.done} seen today</p>
            </section>
          ))}
        </div>
      )}
      <p className="mt-6 text-center text-sm text-white/40">Please wait for your serial number to be called</p>
    </div>
  );
}
