"use client";
import { useState } from "react";
import { X } from "lucide-react";

const PRESETS = ["Best seller", "New", "Top rated", "Pure veg", "Spicy"];

export default function LabelsInput({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState("");

  const add = (l: string) => {
    const t = l.trim();
    if (!t || t.length > 24 || value.length >= 4) return;
    if (value.some((x) => x.toLowerCase() === t.toLowerCase())) return;
    onChange([...value, t]);
    setText("");
  };

  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {value.map((l) => (
          <span key={l} className="flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">
            {l}
            <button type="button" onClick={() => onChange(value.filter((x) => x !== l))} aria-label="Remove label"><X size={12} /></button>
          </span>
        ))}
        {value.length === 0 && <span className="text-xs text-neutral-400">No labels yet</span>}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {PRESETS.filter((p) => !value.some((x) => x.toLowerCase() === p.toLowerCase())).map((p) => (
          <button type="button" key={p} onClick={() => add(p)} className="rounded-full bg-neutral-100 px-2.5 py-1 text-xs font-bold text-neutral-600 hover:bg-neutral-200">
            + {p}
          </button>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(text); } }}
          placeholder="Your own label"
          className="w-full rounded-xl bg-neutral-100 px-3 py-2 text-sm outline-none transition focus:bg-white focus:ring-2 focus:ring-violet-300"
        />
        <button type="button" onClick={() => add(text)} className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-bold text-white">Add</button>
      </div>
      <p className="mt-1 text-[11px] text-neutral-400">Up to 4 labels. The first one shows on the card.</p>
    </div>
  );
}
