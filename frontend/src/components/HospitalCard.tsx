import type { ReactNode } from "react";
import type { HospitalWithDistance } from "../types";

function Badge({ children, tone = "slate" }: { children: ReactNode; tone?: string }) {
  const tones: Record<string, string> = {
    slate: "bg-slate-100 text-slate-600",
    red: "bg-rose-50 text-rose-600 ring-1 ring-rose-100",
    teal: "bg-brand-50 text-brand-700 ring-1 ring-brand-100",
  };
  return (
    <span className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}

export default function HospitalCard({
  hospital: h,
  onSelect,
}: {
  hospital: HospitalWithDistance;
  onSelect: () => void;
}) {
  return (
    <div className="group flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-soft transition duration-200 hover:-translate-y-1 hover:border-brand-200 hover:shadow-card">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-semibold leading-snug text-slate-800 group-hover:text-brand-700">
          {h.name}
        </h3>
        {h.distance_km != null && (
          <span className="shrink-0 rounded-full bg-gradient-to-br from-brand-50 to-brand-100 px-2.5 py-1 text-xs font-bold text-brand-700">
            {h.distance_km} km
          </span>
        )}
      </div>

      {h.address && <p className="mt-1 text-xs text-slate-500">{h.address}</p>}

      <div className="mt-3 flex flex-wrap gap-1.5">
        <Badge tone={h.type === "private" ? "teal" : "slate"}>
          {h.type === "govt" ? "Government" : "Private"}
        </Badge>
        {h.emergency && <Badge tone="red">🚨 Emergency</Badge>}
        {h.open_24_7 && <Badge>24/7</Badge>}
        {h.specialties.slice(0, 3).map((s) => (
          <Badge key={s}>{s.replace(/_/g, " ")}</Badge>
        ))}
      </div>

      <div className="mt-auto flex gap-2 pt-4">
        <button
          onClick={onSelect}
          className="flex-1 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 px-3 py-2.5 text-sm font-semibold text-white shadow-soft transition hover:brightness-105 active:scale-95"
        >
          🗺️ Map &amp; route
        </button>
        {h.phone && (
          <a
            href={`tel:${h.phone}`}
            className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-medium text-slate-700 transition hover:border-brand hover:text-brand active:scale-95"
          >
            📞
          </a>
        )}
      </div>
    </div>
  );
}
