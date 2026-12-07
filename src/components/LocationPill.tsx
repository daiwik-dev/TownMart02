"use client";
import { MapPin, ChevronDown } from "lucide-react";
import { useLocation } from "@/lib/location";

export default function LocationPill() {
  const { loc, info, settled, openPicker } = useLocation();
  let main = "Select location";
  let sub = "";
  let tone = "bg-neutral-100 text-neutral-700";
  if (!settled) {
    main = "...";
  } else if (loc && info) {
    main = info.eta + " min";
    sub = loc.label + " \u00B7 " + info.store_name;
    tone = "bg-violet-50 text-violet-800";
  } else if (loc) {
    main = "Not deliverable";
    sub = loc.label;
    tone = "bg-red-50 text-red-700";
  }
  return (
    <button
      onClick={openPicker}
      className={"flex items-center gap-2 rounded-xl px-3 py-2 text-left transition hover:opacity-90 min-w-0 " + tone}
    >
      <MapPin size={16} className="shrink-0" />
      <span className="min-w-0">
        <span className="block text-sm font-bold leading-tight whitespace-nowrap">{main}</span>
        {sub && <span className="hidden sm:block text-[11px] leading-tight truncate max-w-[200px] opacity-80">{sub}</span>}
      </span>
      <ChevronDown size={14} className="shrink-0 hidden sm:block" />
    </button>
  );
}
