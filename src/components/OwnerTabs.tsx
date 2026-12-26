"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/owner", label: "Shops & orders" },
  { href: "/owner/translations", label: "Kannada names" },
  { href: "/admin", label: "Admin panel" },
];

export default function OwnerTabs() {
  const path = usePathname() || "";
  return (
    <div className="mt-4 flex gap-1 overflow-x-auto rounded-2xl bg-neutral-100 p-1 [scrollbar-width:none]">
      {TABS.map((t) => {
        const on = t.href === "/owner" ? path === "/owner" : path.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            className={"flex-1 whitespace-nowrap rounded-xl px-4 py-2 text-center text-sm font-bold transition " + (on ? "bg-white text-violet-700 shadow-sm" : "text-neutral-500")}
          >
            {t.label}
          </Link>
        );
      })}
    </div>
  );
}
