"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { LayoutDashboard, Bike } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useUser } from "@/lib/useUser";

export default function AuthButton() {
  const { user, loading } = useUser();
  const [role, setRole] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setRole(null);
      return;
    }
    supabase.from("profiles").select("role").eq("id", user.id).single()
      .then(({ data }) => setRole(data?.role ?? "customer"));
  }, [user]);

  if (loading) return <div className="w-20 h-9" />;

  if (!user) {
    return (
      <Link href="/login" className="text-sm font-semibold px-3 py-2 rounded-xl hover:bg-neutral-100 transition">
        Login
      </Link>
    );
  }

  const initial = (user.email ?? "U")[0].toUpperCase();
  return (
    <div className="flex items-center gap-1">
      {role === "admin" && (
        <Link href="/admin" className="flex items-center gap-1.5 rounded-xl bg-neutral-900 text-white text-xs font-bold px-3 py-2">
          <LayoutDashboard size={15} />
          <span className="hidden sm:inline">Admin</span>
        </Link>
      )}
      {role === "rider" && (
        <Link href="/rider" className="flex items-center gap-1.5 rounded-xl bg-neutral-900 text-white text-xs font-bold px-3 py-2">
          <Bike size={15} />
          <span className="hidden sm:inline">Deliveries</span>
        </Link>
      )}
      <Link href="/account" className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-neutral-100 transition">
        <span className="w-8 h-8 rounded-full bg-violet-100 text-violet-700 font-bold flex items-center justify-center text-sm">
          {initial}
        </span>
        <span className="hidden sm:inline text-sm font-semibold">Account</span>
      </Link>
    </div>
  );
}
