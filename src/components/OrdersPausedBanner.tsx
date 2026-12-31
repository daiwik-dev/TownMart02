"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { BellOff } from "lucide-react";
import { useOrdersPaused } from "@/lib/paused";
import { useLang } from "@/lib/i18n";

const DEFAULT_MSG = "Orders are turned off right now. You can browse, but ordering is paused.";
const DEFAULT_TOAST = "Orders are turned off right now.";

export default function OrdersPausedBanner() {
  const s = useOrdersPaused();
  const { lang } = useLang();
  const path = usePathname() || "";
  const [toast, setToast] = useState(false);

  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const on = () => {
      setToast(true);
      if (t) clearTimeout(t);
      t = setTimeout(() => setToast(false), 3500);
    };
    window.addEventListener("tm-orders-paused", on);
    return () => {
      window.removeEventListener("tm-orders-paused", on);
      if (t) clearTimeout(t);
    };
  }, []);

  if (!s.paused || /^\/(owner|shopkeeper|admin|rider)(\/|$)/.test(path)) return null;

  const custom = (lang === "kn" ? s.messageKn || s.message : s.message).trim();

  return (
    <>
      <div role="status" className="relative z-50 flex items-start gap-2.5 bg-amber-100 px-4 py-2.5 text-amber-950 ring-1 ring-amber-200">
        <BellOff size={18} className="mt-0.5 shrink-0" />
        <p className="text-sm font-bold leading-snug" data-no-translate={custom ? "true" : undefined}>
          {custom || DEFAULT_MSG}
        </p>
      </div>
      {toast && (
        <div
          role="alert"
          data-no-translate={custom ? "true" : undefined}
          className="fixed inset-x-3 bottom-24 z-[60] mx-auto w-fit max-w-md rounded-2xl bg-neutral-900 px-5 py-3 text-center text-sm font-bold text-white shadow-2xl"
        >
          {custom || DEFAULT_TOAST}
        </div>
      )}
    </>
  );
}
