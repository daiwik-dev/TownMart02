"use client";
import { useRef, useState, type ReactNode } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { supabase } from "@/lib/supabase";

export const R = "\u20B9";
export const inp =
  "w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm outline-none focus:border-neutral-900 transition";
export const btn =
  "rounded-lg bg-neutral-900 text-white text-sm font-semibold px-4 py-2 hover:bg-neutral-700 transition disabled:opacity-40";
export const btn2 =
  "rounded-lg border border-neutral-200 bg-white text-sm font-semibold px-4 py-2 hover:bg-neutral-50 transition disabled:opacity-40";

export type Rider = { id: string; email: string; full_name: string | null; phone: string | null; is_active: boolean };

export function slugify(s: string) {
  const base = s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "item";
  return base + "-" + Math.random().toString(36).slice(2, 6);
}

export function pctOff(mrp: number | null, price: number) {
  return mrp && mrp > price ? Math.round((1 - price / mrp) * 100) : 0;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs font-semibold text-neutral-500">{label}</span>
      <div className="mt-1">{children}</div>
      {hint && <span className="block mt-1 text-[11px] text-neutral-400">{hint}</span>}
    </label>
  );
}

export function Switch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={"relative w-10 h-6 rounded-full transition shrink-0 " + (on ? "bg-neutral-900" : "bg-neutral-300")}
    >
      <span className={"absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all " + (on ? "left-[18px]" : "left-0.5")} />
    </button>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/40" onClick={onClose}>
      <div
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto bg-white rounded-t-2xl sm:rounded-2xl p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold">{title}</h3>
          <button onClick={onClose} aria-label="Close">
            <X size={18} className="text-neutral-500" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function resize(file: File, max = 800): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not read this image"))), "image/webp", 0.85);
    };
    img.onerror = () => reject(new Error("This file is not a valid image"));
    img.src = url;
  });
}

export function ImageUpload({ value, onChange, folder }: { value: string; onChange: (v: string) => void; folder: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function pick(file: File | undefined) {
    if (!file) return;
    setErr("");
    if (!file.type.startsWith("image/")) {
      setErr("Please choose an image file.");
      return;
    }
    setBusy(true);
    try {
      const blob = await resize(file);
      const path = folder + "/" + Date.now() + "-" + Math.random().toString(36).slice(2, 7) + ".webp";
      const { error } = await supabase.storage.from("catalog").upload(path, blob, {
        contentType: "image/webp",
        cacheControl: "31536000",
      });
      if (error) throw error;
      onChange(supabase.storage.from("catalog").getPublicUrl(path).data.publicUrl);
    } catch (e: any) {
      setErr(e?.message ?? "Upload failed.");
    }
    setBusy(false);
    if (ref.current) ref.current.value = "";
  }

  return (
    <div className="flex items-center gap-3">
      <div className="w-20 h-20 rounded-xl border border-dashed border-neutral-300 bg-neutral-50 overflow-hidden flex items-center justify-center">
        {busy ? (
          <Loader2 className="animate-spin text-neutral-400" />
        ) : value ? (
          <img src={value} alt="" className="w-full h-full object-contain" />
        ) : (
          <ImagePlus className="text-neutral-300" />
        )}
      </div>
      <div className="space-y-1">
        <button type="button" className={btn2} onClick={() => ref.current?.click()} disabled={busy}>
          {value ? "Change photo" : "Upload photo"}
        </button>
        {value && (
          <button type="button" onClick={() => onChange("")} className="block text-xs text-neutral-500 underline">
            Remove
          </button>
        )}
        {err && <p className="text-xs text-red-600 max-w-[220px]">{err}</p>}
      </div>
      <input ref={ref} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  );
}
