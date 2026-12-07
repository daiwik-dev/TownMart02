"use client";
import { MapPin, ChevronDown } from "lucide-react";
import { useLocation } from "@/lib/location";

export default function LocationPill() {
  const { loc, info, settled, error, openPicker } = useLocation();
  let top = "Select location";
  let sub = "Tap to choose";
  let tone = "bg-neutral-100 text-neutral-800";
  if (!settled) {
    top = "Delivery in ...";
    sub = "Checking";
  } else if (loc && info) {
    top = "Delivery in " + info.eta + " min";
    sub = loc.label;
    tone = "bg-violet-50 text-violet-900";
  } else if (loc && error) {
    top = "Can't check location";
    sub = "Tap to retry";
    tone = "bg-amber-50 text-amber-800";
  } else if (loc) {
    top = "Not deliverable here";
    sub = loc.label;
    tone = "bg-red-50 text-red-700";
  }
  return (
    <button
      onClick={openPicker}
      className={"flex min-w-0 flex-1 sm:flex-none sm:max-w-[300px] items-center gap-2 rounded-xl px-3 py-2 text-left transition hover:opacity-90 " + tone}
    >
      <MapPin size={18} className="shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-extrabold leading-tight truncate">{top}</span>
        <span className="block text-[11px] leading-tight truncate opacity-75">{sub}</span>
      </span>
      <ChevronDown size={14} className="shrink-0" />
    </button>
  );
}
