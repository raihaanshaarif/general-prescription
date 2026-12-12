import { Download, ShieldCheck } from "lucide-react";

// Each clinic's data is backed up every night with the whole database, by whoever runs this
// service. Here a clinic admin downloads their own clinic's records, e.g. to keep a copy.
export default function ClinicDataPage() {
  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <h1 className="page-title">Export Data</h1>

      <div className="card space-y-4">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 bg-primary-100 rounded-lg flex items-center justify-center flex-shrink-0">
            <Download size={24} className="text-primary-600" />
          </div>
          <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
            <p>
              Download all of your clinic&apos;s records as one file: patients, appointments,
              prescriptions, bills and payments, inventory, expenses, lab work, settings and your
              own medicines and advice.
            </p>
            <p>
              The file is in JSON, a plain text format other software can read. It contains patient
              information, so keep it somewhere safe and don&apos;t send it by email or chat.
              Passwords are never included.
            </p>
            <a href="/api/export" className="btn-primary inline-flex" download>
              <Download size={15} /> Download clinic data
            </a>
          </div>
        </div>
      </div>

      <div className="card flex items-start gap-4">
        <div className="w-12 h-12 bg-emerald-100 rounded-lg flex items-center justify-center flex-shrink-0">
          <ShieldCheck size={24} className="text-emerald-600" />
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          You don&apos;t need to do anything to keep your data safe: everything is backed up
          automatically every night. Downloads are recorded in the audit log.
        </p>
      </div>
    </div>
  );
}
