"use client";
import Link from "next/link";
import { useLocation } from "@/lib/location";

export default function LocationGate({ kind }: { kind: "need" | "blocked" | "error" }) {
  const { loc, error, openPicker, retry } = useLocation();
  const icon = kind === "need" ? "\u{1F4CD}" : kind === "blocked" ? "\u{1F6F5}" : "\u26A0\uFE0F";
  const title =
    kind === "need" ? "Where should we deliver?" : kind === "blocked" ? "We do not deliver there yet" : "We could not check your location";
  const text =
    kind === "need"
      ? "Choose your location to see what is available near you and how fast we can reach you."
      : kind === "blocked"
      ? (loc?.label ? loc.label + " is" : "That spot is") + " outside our delivery area right now. Try another spot or address."
      : "Something went wrong while checking. Please try again.";

  return (
    <div className="mx-auto max-w-md px-6 py-14 text-center">
      <div className="mx-auto w-24 h-24 rounded-3xl bg-violet-100 flex items-center justify-center text-5xl">{icon}</div>
      <h2 className="mt-6 text-2xl font-black">{title}</h2>
      <p className="mt-2 text-sm text-neutral-500">{text}</p>
      {kind === "error" && error && <p className="mt-2 text-[11px] text-red-500 break-words">{error}</p>}
      <div className="mt-6 space-y-3">
        {kind === "error" ? (
          <button onClick={retry} className="w-full rounded-xl bg-violet-600 text-white font-bold py-3.5">Try again</button>
        ) : (
          <button onClick={openPicker} className="w-full rounded-xl bg-violet-600 text-white font-bold py-3.5 shadow-lg shadow-violet-200">
            Choose location
          </button>
        )}
        <Link href="/location" className="block w-full rounded-xl border border-neutral-200 bg-white font-bold py-3.5">
          Pin it on the map
        </Link>
      </div>
    </div>
  );
}
