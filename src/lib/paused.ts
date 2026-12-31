import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type PausedState = { paused: boolean; message: string; messageKn: string };

let state: PausedState = { paused: false, message: "", messageKn: "" };
const listeners = new Set<() => void>();
let started = false;

export async function refreshPaused() {
  const { data } = await supabase
    .from("store_settings")
    .select("orders_paused, pause_message, pause_message_kn")
    .eq("id", 1)
    .maybeSingle();
  if (!data) return;
  const next: PausedState = {
    paused: !!data.orders_paused,
    message: (data.pause_message as string) ?? "",
    messageKn: (data.pause_message_kn as string) ?? "",
  };
  if (next.paused !== state.paused || next.message !== state.message || next.messageKn !== state.messageKn) {
    state = next;
    listeners.forEach((l) => l());
  }
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  refreshPaused();
  setInterval(refreshPaused, 30000);
  window.addEventListener("focus", refreshPaused);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshPaused(); });
}

// used by the cart: true means "do not add"
export function isPaused(): boolean {
  start();
  if (state.paused && typeof window !== "undefined") window.dispatchEvent(new Event("tm-orders-paused"));
  return state.paused;
}

export function useOrdersPaused(): PausedState {
  const [, force] = useState(0);
  useEffect(() => {
    start();
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);
  return state;
}
