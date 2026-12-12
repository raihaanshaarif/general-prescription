"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Printer } from "lucide-react";
import { PrescriptionPaper } from "@/components/prescription/prescription-paper";
import { downloadPaperPdf, pdfName } from "@/lib/paper-pdf";
import type { loadPaper } from "@/lib/rx-share";

type Paper = NonNullable<Awaited<ReturnType<typeof loadPaper>>>;

export function SharedPrescription({ paper, expiresOn }: { paper: Paper; expiresOn: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  // Shrink the A4 paper to fit a phone screen; the PDF is still made at full size
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    const fit = () => setZoom(Math.min(1, (window.innerWidth - 24) / 794));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  const download = async () => {
    if (!ref.current) return;
    setBusy(true);
    await downloadPaperPdf(ref.current, pdfName(paper.patient.patientNo, paper.appointment.datetime)).finally(() => setBusy(false));
  };

  return (
    <main className="min-h-screen bg-slate-100 py-4 print:bg-white print:py-0">
      <div className="no-print mx-auto mb-3 flex max-w-[794px] flex-wrap items-center justify-between gap-2 px-3">
        <div>
          <p className="font-semibold text-slate-900">{paper.clinic}</p>
          <p className="text-[12px] text-slate-500">
            Prescription for {paper.patient.name} • link works until{" "}
            {expiresOn}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => window.print()} className="btn-secondary btn-sm">
            <Printer size={14} /> Print
          </button>
          <button type="button" onClick={download} disabled={busy} className="btn-primary btn-sm">
            <Download size={14} /> {busy ? "Making PDF..." : "Download PDF"}
          </button>
        </div>
      </div>
      <div className="overflow-x-auto px-3 print:overflow-visible print:px-0">
        <PrescriptionPaper
          patient={paper.patient}
          doctor={paper.doctor}
          appointment={paper.appointment}
          data={paper.data}
          settings={paper.settings}
          paperRef={ref}
          paperStyle={{ width: 794, zoom, margin: "0 auto" }}
        />
      </div>
    </main>
  );
}
