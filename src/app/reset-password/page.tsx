"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { supabase } from "@/lib/supabase";

export default function ResetPassword() {
  const [ready, setReady] = useState(false);
  const [expired, setExpired] = useState(false);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) setReady(true);
    });
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true);
    });
    const t = setTimeout(() => setExpired(true), 4000);
    return () => {
      sub.subscription.unsubscribe();
      clearTimeout(t);
    };
  }, []);

  async function save() {
    setMsg("");
    if (pw.length < 8) {
      setMsg("Password must be at least 8 characters.");
      return;
    }
    if (pw !== pw2) {
      setMsg("The two passwords do not match.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) setMsg(error.message);
    else {
      setDone(true);
      setTimeout(() => (window.location.href = "/"), 1500);
    }
  }

  const input =
    "w-full rounded-xl border border-neutral-200 px-4 py-3 outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-100";

  return (
    <main className="min-h-screen bg-[#fafaf7] flex items-center justify-center p-6">
      <div className="w-full max-w-sm bg-white rounded-3xl border border-neutral-100 shadow-sm p-7 space-y-5">
        <h1 className="text-2xl font-black">Set a new password</h1>

        {done ? (
          <p className="text-green-700 bg-green-50 rounded-xl px-3 py-2.5 text-sm">
            Password updated! Taking you to the shop...
          </p>
        ) : !ready ? (
          expired ? (
            <div className="space-y-3 text-sm">
              <p className="text-neutral-600">This reset link is invalid or has expired.</p>
              <Link href="/login" className="inline-block rounded-xl bg-violet-600 text-white font-bold px-5 py-2.5">
                Request a new link
              </Link>
            </div>
          ) : (
            <p className="text-sm text-neutral-500">Checking your link...</p>
          )
        ) : (
          <>
            <div className="relative">
              <input
                type={show ? "text" : "password"}
                autoComplete="new-password"
                placeholder="New password (8+ characters)"
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                className={input + " pr-12"}
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400"
                aria-label={show ? "Hide password" : "Show password"}
              >
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            <input
              type={show ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Confirm new password"
              value={pw2}
              onChange={(e) => setPw2(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && save()}
              className={input}
            />
            {msg && <p className="text-sm text-red-600">{msg}</p>}
            <button
              onClick={save}
              disabled={busy}
              className="w-full rounded-xl bg-violet-600 hover:bg-violet-700 transition text-white py-3 font-bold shadow-lg shadow-violet-200 disabled:opacity-40"
            >
              {busy ? "Saving..." : "Update password"}
            </button>
          </>
        )}
      </div>
    </main>
  );
}
