
"use client";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import Brand from "@/components/Brand";
import AuthButton from "@/components/AuthButton";

export default function ShopHeader({ back }: { back?: string }) {
  return (
    <header className="sticky top-0 z-40 border-b border-neutral-100 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-3 py-3 sm:px-4">
        {back && (
          <Link href={back} aria-label="Back" className="rounded-xl bg-neutral-100 p-2 text-neutral-600">
            <ChevronLeft size={20} />
          </Link>
        )}
        <Brand />
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <AuthButton />
        </div>
      </div>
    </header>
  );
}
