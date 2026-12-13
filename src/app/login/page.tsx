"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { supabase } from "@/lib/supabase";

function go() {
  const next = new URLSearchParams(window.location.search).get("next");
  window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

type Mode = "login" | "signup" | "forgot";

export default function Login() {
  const [mode, setMode] = useState<Mode>("login");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) go();
    });
  }, []);

  function switchMode(m: Mode) {
    setMode(m);
    setMsg("");
    setOk("");
  }

  function friendly(m: string) {
    if (/invalid login/i.test(m)) return "Wrong email or password.";
    if (/already registered/i.test(m)) return "This email already has an account. Please log in.";
    if (/rate limit/i.test(m)) return "Too many attempts. Please wait a few minutes and try again.";
    return m;
  }

  async function submit() {
    setMsg("");
    setOk("");
    const mail = email.trim();

    if (mode === "signup" && !/^\d{10}$/.test(phone)) {
      setMsg("Enter a 10 digit phone number.");
      return;
    }
    if (!/\S+@\S+\.\S+/.test(mail)) {
      setMsg("Enter a valid email address.");
      return;
    }
    if (mode !== "forgot" && password.length < 8) {
      setMsg("Password must be at least 8 characters.");
      return;
    }

    setLoading(true);
    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email: mail, password });
      setLoading(false);
      if (error) setMsg(friendly(error.message));
      else go();
    } else if (mode === "signup") {
      const { data, error } = await supabase.auth.signUp({
        email: mail,
        password,
        options: { data: { phone } },
      });
      setLoading(false);
      if (error) setMsg(friendly(error.message));
      else if (data.session) go();
      else setOk("Account created. Please check your email to confirm, then log in.");
    } else {
      const { error } = await supabase.auth.resetPasswordForEmail(mail, {
        redirectTo: window.location.origin + "/reset-password",
      });
      setLoading(false);
      if (error) setMsg(friendly(error.message));
      else setOk("If this email has an account, a reset link is on its way. Check your inbox and spam.");
    }
  }

  const input =
    "w-full rounded-xl border border-neutral-200 px-4 py-3 outline-none focus:border-violet-600 focus:ring-2 focus:ring-violet-100";

  return (
    <main className="min-h-screen grid lg:grid-cols-2 bg-[#fafaf7]">
      <section className="hidden lg:flex flex-col justify-between bg-gradient-to-br from-violet-700 to-violet-500 text-white p-12 relative overflow-hidden">
        <div className="absolute -right-24 -bottom-24 text-[320px] leading-none opacity-20 rotate-12 select-none">
          {"\u{1F6D2}"}
        </div>
        <p className="text-2xl font-black">FlashCart</p>
        <div className="relative">
          <h2 className="text-4xl font-black leading-tight">
            Groceries at your door
            <br />
            in minutes.
          </h2>
          <p className="mt-3 text-white/80">Create an account once and reorder in a few taps.</p>
        </div>
        <p className="text-sm text-white/70">Cash on delivery &middot; Made for our town</p>
      </section>

      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <Link href="/" className="inline-flex items-center gap-1 text-sm font-semibold text-neutral-600">
            <ArrowLeft size={16} /> Back to shop
          </Link>

          <div className="mt-6 bg-white rounded-3xl border border-neutral-100 shadow-sm p-7 space-y-5">
            {mode !== "forgot" ? (
              <div className="grid grid-cols-2 gap-1 bg-neutral-100 rounded-xl p-1">
                {(["login", "signup"] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => switchMode(m)}
                    className={
                      "rounded-lg py-2 text-sm font-bold transition " +
                      (mode === m ? "bg-white shadow text-violet-700" : "text-neutral-500")
                    }
                  >
                    {m === "login" ? "Log in" : "Sign up"}
                  </button>
                ))}
              </div>
            ) : (
              <div>
                <h1 className="text-2xl font-black">Forgot password?</h1>
                <p className="mt-1 text-sm text-neutral-500">Enter your email and we will send you a reset link.</p>
              </div>
            )}

            {mode === "signup" && (
              <div className="flex items-center rounded-xl border border-neutral-200 focus-within:border-violet-600 focus-within:ring-2 focus-within:ring-violet-100">
                <span className="pl-4 pr-2 text-neutral-500">+91</span>
                <input
                  inputMode="numeric"
                  autoComplete="tel-national"
                  maxLength={10}
                  placeholder="10 digit phone number"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                  className="w-full py-3 pr-4 outline-none bg-transparent"
                />
              </div>
            )}

            <input
              type="email"
              autoComplete="email"
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && submit()}
              className={input}
            />

            {mode !== "forgot" && (
              <div className="relative">
                <input
                  type={show ? "text" : "password"}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  placeholder={mode === "signup" ? "Create a password (8+ characters)" : "Password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && submit()}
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
            )}

            {mode === "login" && (
              <div className="text-right -mt-2">
                <button onClick={() => switchMode("forgot")} className="text-sm font-semibold text-violet-600">
                  Forgot password?
                </button>
              </div>
            )}

            {msg && <p className="text-sm text-red-600">{msg}</p>}
            {ok && <p className="text-sm text-green-700 bg-green-50 rounded-xl px-3 py-2.5">{ok}</p>}

            <button
              onClick={submit}
              disabled={loading}
              className="w-full rounded-xl bg-violet-600 hover:bg-violet-700 transition text-white py-3 font-bold shadow-lg shadow-violet-200 disabled:opacity-40"
            >
              {loading
                ? "Please wait..."
                : mode === "login"
                ? "Log in"
                : mode === "signup"
                ? "Create account"
                : "Send reset link"}
            </button>

            {mode === "forgot" && (
              <button onClick={() => switchMode("login")} className="w-full text-sm text-neutral-500">
                Back to log in
              </button>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}

