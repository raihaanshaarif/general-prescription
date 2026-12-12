"use client";
import { PatientTimeline } from "@/components/patients/patient-timeline";
import type { TimelineEvent } from "@/lib/patient-timeline";

import Link from "next/link";
import {
  User,
  Phone,
  Mail,
  MapPin,
  Calendar,
  Droplets,
  Briefcase,
  FileText,
} from "lucide-react";
import { formatDate, formatCurrency, calcAge } from "@/lib/utils";

interface PatientProfileProps {
  patient: {
    id: number;
    patientNo: number;
    name: string;
    phone: string;
    email: string;
    gender: string;
    dob: string;
    bloodGroup: string;
    address: string;
    occupation: string;
    createdAt: string;
  };
  appointments: {
    id: number;
    doctorName: string;
    datetime: string;
    status: string;
    hasPrescription: boolean;
  }[];
  financials: {
    totalBill: number;
    totalPaid: number;
    totalDue: number;
  };
  timeline: TimelineEvent[];
  canSendToLab?: boolean;
}

export function PatientProfileClient({
  patient,
  appointments,
  financials,
  timeline,
  canSendToLab = false,
}: PatientProfileProps) {
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="card">
        <div className="flex flex-col md:flex-row items-start md:items-center gap-4">
          <div className="w-16 h-16 bg-primary-100 rounded-full flex items-center justify-center">
            <User size={32} className="text-primary-600" />
          </div>
          <div className="flex-1">
            <h2 className="page-title">
              {patient.name}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Patient ID: PIDN-{patient.patientNo} | Registered:{" "}
              {formatDate(patient.createdAt)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canSendToLab && (
              <Link href={`/dashboard/lab-work/new?patient=${patient.id}`} className="btn-secondary text-sm">
                Send to Lab
              </Link>
            )}
            <Link
              href={`/dashboard/patients/${patient.id}/edit`}
              className="btn-secondary text-sm"
            >
              Edit Patient
            </Link>
            <Link
              href={`/dashboard/patients/${patient.id}/ledger`}
              className="btn-primary text-sm flex items-center gap-2"
            >
              <FileText size={16} />
              View Ledger
            </Link>
            <Link
              href={`/dashboard/appointments/add?patientId=${patient.id}`}
              className="btn-primary text-sm"
            >
              New Appointment
            </Link>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Patient Info */}
        <div className="card space-y-4">
          <h3 className="font-semibold text-slate-800 dark:text-slate-200">Patient Information</h3>
          <div className="space-y-3">
            {patient.phone && (
              <div className="flex items-center gap-3 text-sm">
                <Phone size={16} className="text-slate-400 dark:text-slate-400" />
                <a
                  href={`tel:${patient.phone}`}
                  className="text-primary-600 dark:text-primary-400 hover:underline"
                >
                  {patient.phone}
                </a>
              </div>
            )}
            {patient.email && (
              <div className="flex items-center gap-3 text-sm">
                <Mail size={16} className="text-slate-400 dark:text-slate-400" />
                <span>{patient.email}</span>
              </div>
            )}
            {patient.gender && (
              <div className="flex items-center gap-3 text-sm">
                <User size={16} className="text-slate-400 dark:text-slate-400" />
                <span>{patient.gender}</span>
              </div>
            )}
            {patient.dob && (
              <div className="flex items-center gap-3 text-sm">
                <Calendar size={16} className="text-slate-400 dark:text-slate-400" />
                <span>
                  {formatDate(patient.dob)} ({calcAge(patient.dob)} years)
                </span>
              </div>
            )}
            {patient.bloodGroup && (
              <div className="flex items-center gap-3 text-sm">
                <Droplets size={16} className="text-slate-400 dark:text-slate-400" />
                <span>{patient.bloodGroup}</span>
              </div>
            )}
            {patient.occupation && (
              <div className="flex items-center gap-3 text-sm">
                <Briefcase size={16} className="text-slate-400 dark:text-slate-400" />
                <span>{patient.occupation}</span>
              </div>
            )}
            {patient.address && (
              <div className="flex items-center gap-3 text-sm">
                <MapPin size={16} className="text-slate-400 dark:text-slate-400" />
                <span>{patient.address}</span>
              </div>
            )}
          </div>
        </div>

        {/* Financial Summary */}
        <div className="card space-y-4">
          <h3 className="font-semibold text-slate-800 dark:text-slate-200">Financial Summary</h3>
          <div className="space-y-3">
            <div className="flex justify-between items-center p-3 bg-primary-50 dark:bg-slate-900 rounded-lg">
              <span className="text-sm text-slate-600 dark:text-slate-400">Total Bill</span>
              <span className="font-bold text-primary-700 dark:text-primary-400">
                {formatCurrency(financials.totalBill)}
              </span>
            </div>
            <div className="flex justify-between items-center p-3 bg-emerald-50 dark:bg-emerald-950 rounded-lg">
              <span className="text-sm text-slate-600 dark:text-slate-400">Total Paid</span>
              <span className="font-bold text-emerald-700 dark:text-emerald-300">
                {formatCurrency(financials.totalPaid)}
              </span>
            </div>
            <div className="flex justify-between items-center p-3 bg-red-50 dark:bg-red-950 rounded-lg">
              <span className="text-sm text-slate-600 dark:text-slate-400">Total Due</span>
              <span className="font-bold text-red-700 dark:text-red-300">
                {formatCurrency(financials.totalDue)}
              </span>
            </div>
          </div>
        </div>

        {/* Quick Stats */}
        <div className="card space-y-4">
          <h3 className="font-semibold text-slate-800 dark:text-slate-200">Visit History</h3>
          <div className="text-center py-4">
            <p className="page-title text-primary-600 dark:text-primary-400">
              {appointments.length}
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Total Appointments</p>
            {appointments[0] && (
              <p className="mt-1 text-xs text-slate-400">Last visit {formatDate(appointments[0].datetime)} with {appointments[0].doctorName}</p>
            )}
          </div>
        </div>
      </div>

      {/* Everything that happened to this patient, newest first */}
      <PatientTimeline events={timeline} />
    </div>
  );
}
