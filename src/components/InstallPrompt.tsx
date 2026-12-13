"use client";
import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";

export default function InstallPrompt() {
  const [ev, setEv] = useState<any>(null);
  const [hidden, setHidden] = useState(true);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem("townmart-install-dismissed")) return;
    } catch {}
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone;
    if (standalone) return;
    if (/iphone|ipad|ipod/i.test(navigator.userAgent)) {
      setIos(true);
      setHidden(false);
    }
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEv(e);
      setHidden(false);
    };
    const onInstalled = () => setHidden(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function install() {
    if (!ev) return;
    ev.prompt();
    try {
      await ev.userChoice;
    } catch {}
    setEv(null);
    setHidden(true);
  }

  function dismiss() {
    try {
      localStorage.setItem("townmart-install-dismissed", "1");
    } catch {}
    setHidden(true);
  }

  if (hidden) return null;

  return (
    <div className="mt-4 flex items-center gap-3 rounded-2xl bg-gradient-to-r from-violet-700 to-violet-500 p-4 text-white">
      <div className="w-11 h-11 shrink-0 rounded-xl bg-white/20 flex items-center justify-center">
        <Download size={22} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-black leading-tight">Get the FlashCart app</p>
        <p className="text-xs text-white/85">
          {ios ? "Tap Share, then Add to Home Screen." : "Order faster, right from your home screen."}
        </p>
      </div>
      {!ios && (
        <button onClick={install} className="shrink-0 rounded-xl bg-white px-4 py-2 text-sm font-bold text-violet-700">
          Install
        </button>
      )}
      <button onClick={dismiss} aria-label="Dismiss" className="shrink-0 p-1">
        <X size={18} />
      </button>
    </div>
  );
}

