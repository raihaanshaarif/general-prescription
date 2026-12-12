"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Building2, Star, MapPin, Phone, ArrowRight, LogOut } from "lucide-react";
import { signOut } from "next-auth/react";

interface Chamber {
  id: number;
  name: string;
  address?: string | null;
  phone?: string | null;
  isDefault: boolean;
  todayAppointments?: number;
}

export function ChamberSelectorClient({
  userName,
  chambers,
  autoSelect,
}: {
  userName: string;
  chambers: Chamber[];
  autoSelect?: boolean;
}) {
  const router = useRouter();
  const { update } = useSession();
  const [selecting, setSelecting] = useState<number | null>(null);

  const handleSelect = async (chamber: Chamber) => {
    setSelecting(chamber.id);
    await update({
      activeChamberId: chamber.id,
      activeChamberName: chamber.name,
    });
    router.push("/dashboard");
    router.refresh();
  };

  // Auto-select if only one chamber
  useEffect(() => {
    if (autoSelect && chambers.length === 1) {
      handleSelect(chambers[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSelect]);

  if (autoSelect && chambers.length === 1) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-[3px] border-slate-200 border-t-primary-600 rounded-full animate-spin"></div>
          <p className="text-sm text-slate-400">Entering {chambers[0].name}...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 py-12 px-6">
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex w-12 h-12 bg-primary-600 rounded-lg items-center justify-center shadow-sm mb-4">
            <Building2 size={22} className="text-white" />
          </div>
          <h1 className="text-[24px] font-semibold tracking-tight text-slate-900">
            Hello, {userName}
          </h1>
          <p className="text-slate-500 mt-1">
            Where are you practicing today?
          </p>
        </div>

        {/* Chamber Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
          {chambers.map((chamber) => (
            <button
              key={chamber.id}
              onClick={() => handleSelect(chamber)}
              disabled={selecting !== null}
              className="group bg-white rounded-lg border border-slate-200 p-5 text-left shadow-card hover:border-primary-400 hover:shadow-elevated transition-[border-color,box-shadow] duration-150 disabled:opacity-50 disabled:pointer-events-none"
            >
              <div className="flex items-start justify-between mb-4">
                <div className="w-10 h-10 bg-primary-50 group-hover:bg-primary-100 rounded-md flex items-center justify-center transition-colors">
                  <Building2 size={20} className="text-primary-600" />
                </div>
                {chamber.isDefault && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-500/20">
                    <Star size={10} className="mr-1" /> Default
                  </span>
                )}
              </div>

              <h3 className="text-[15px] font-semibold text-slate-900 mb-2 group-hover:text-primary-700 transition-colors">
                {chamber.name}
              </h3>

              <div className="space-y-1.5 mb-4">
                {chamber.address && (
                  <div className="flex items-start gap-2 text-xs text-slate-500">
                    <MapPin size={12} className="mt-0.5 flex-shrink-0" />
                    <span className="truncate">{chamber.address}</span>
                  </div>
                )}
                {chamber.phone && (
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Phone size={12} />
                    <span>{chamber.phone}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <span className="text-xs text-slate-500">
                  {chamber.todayAppointments !== undefined ? (
                    <>
                      <strong className="text-slate-700">
                        {chamber.todayAppointments}
                      </strong>{" "}
                      today
                    </>
                  ) : (
                    "Available"
                  )}
                </span>
                {selecting === chamber.id ? (
                  <div className="w-4 h-4 border-2 border-primary-500 border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <ArrowRight
                    size={14}
                    className="text-slate-300 group-hover:text-primary-600 group-hover:translate-x-1 transition-all"
                  />
                )}
              </div>
            </button>
          ))}
        </div>

        {/* Sign out option */}
        <div className="text-center">
          <button
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-slate-600 transition-colors"
          >
            <LogOut size={13} />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
