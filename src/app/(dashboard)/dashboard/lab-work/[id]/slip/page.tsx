import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canAccessPatient } from "@/lib/access";
import { formatDate } from "@/lib/utils";
import { ReceiptActions } from "../../../billing/receipt/[id]/receipt-actions";

/** The work order that goes to the lab with the impression. No prices: the patient may see it. */
export default async function LabSlipPage(props: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const user = session.user as any;
  const id = Number((await props.params).id);
  const c = Number.isInteger(id)
    ? await prisma.labCase.findUnique({
        where: { id },
        include: {
          patient: { select: { patientNo: true, name: true, gender: true, age: true } },
          doctor: { select: { firstName: true, lastName: true, designation: true } },
          chamber: { select: { name: true, address: true, phone: true } },
          vendor: { select: { name: true, phone: true, address: true } },
        },
      })
    : null;
  if (!c || !(await canAccessPatient(user, c.patientId))) notFound();
  const settings = await prisma.settings.findFirst({ select: { companyName: true, companyTagline: true } });

  const row = (label: string, value: React.ReactNode) => (
    <tr>
      <th className="w-40 border border-slate-300 bg-slate-50 px-3 py-2 text-left text-[13px] font-medium text-slate-600">{label}</th>
      <td className="border border-slate-300 px-3 py-2 text-[14px] text-slate-900">{value}</td>
    </tr>
  );

  return (
    <div className="mx-auto max-w-2xl">
      <ReceiptActions autoPrint={false} label="Print lab slip" />
      <div className="bg-white p-8 text-slate-900 shadow-card print:p-0 print:shadow-none">
        <div className="flex items-start justify-between border-b-2 border-slate-800 pb-3">
          <div>
            <p className="text-xl font-bold">{settings?.companyName ?? "Dental Clinic"}</p>
            {c.chamber && (
              <p className="text-[12px] text-slate-600">
                {c.chamber.name}
                {c.chamber.address ? ` · ${c.chamber.address}` : ""}
                {c.chamber.phone ? ` · ${c.chamber.phone}` : ""}
              </p>
            )}
          </div>
          <div className="text-right">
            <p className="text-lg font-bold">LAB WORK ORDER</p>
            <p className="font-mono text-sm">LAB-{c.caseNo}</p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-4 text-[13px]">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-slate-500">To</p>
            <p className="font-semibold">{c.vendor.name}</p>
            {c.vendor.phone && <p>{c.vendor.phone}</p>}
            {c.vendor.address && <p className="text-slate-600">{c.vendor.address}</p>}
          </div>
          <div className="text-right">
            <p>Sent: <strong>{formatDate(c.sentDate)}</strong></p>
            {c.dueDate && <p>Needed back by: <strong>{formatDate(c.dueDate)}</strong></p>}
            {c.remakeCount > 0 && <p className="font-semibold">REMAKE {c.remakeCount}</p>}
          </div>
        </div>

        <table className="mt-4 w-full border-collapse">
          <tbody>
            {row("Patient", <>{c.patient.name} <span className="font-mono text-[12px] text-slate-500">PIDN-{c.patient.patientNo}</span>{[c.patient.gender, c.patient.age ? `${c.patient.age} y` : ""].filter(Boolean).length > 0 && <span className="text-slate-600"> · {[c.patient.gender, c.patient.age ? `${c.patient.age} y` : ""].filter(Boolean).join(", ")}</span>}</>)}
            {row("Doctor", <>{`${c.doctor.firstName} ${c.doctor.lastName}`.trim()}{c.doctor.designation && <span className="text-slate-600"> · {c.doctor.designation}</span>}</>)}
            {row("Work", <strong>{c.work}</strong>)}
            {row("Teeth", c.teeth || "-")}
            {row("Shade", c.shade || "-")}
            {c.remakeCount > 0 && c.remakeReason && row("Remake reason", c.remakeReason)}
            {row("Instructions", <span className="whitespace-pre-line">{c.instructions || "-"}</span>)}
          </tbody>
        </table>

        <div className="mt-16 grid grid-cols-2 gap-8 text-[12px] text-slate-600">
          <div className="border-t border-slate-400 pt-1 text-center">Doctor&apos;s signature</div>
          <div className="border-t border-slate-400 pt-1 text-center">Received by the lab (date)</div>
        </div>
      </div>
    </div>
  );
}
