"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft, ShoppingBag } from "lucide-react";
import Brand from "@/components/Brand";
import AuthButton from "@/components/AuthButton";
import LangSwitch from "@/components/LangSwitch";
import { useCart } from "@/lib/cart";

const rs = "\u20B9";

export default function ShopHeader({ back }: { back?: string }) {
  const { count, subtotal } = useCart();
  const path = usePathname();
  const showCart = path !== "/owner" && path !== "/shopkeeper";
  const showBar = (path === "/shop" || path === "/section") && count > 0;

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-neutral-100 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-3 py-3 sm:px-4">
          {back && (
            <Link href={back} aria-label="Back" className="rounded-xl bg-neutral-100 p-2 text-neutral-600">
              <ChevronLeft size={20} />
            </Link>
          )}
          <Brand />
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <LangSwitch />
            <AuthButton />
            {showCart && (
              <Link
                href="/cart"
                aria-label="Cart"
                className={"relative flex items-center rounded-xl p-2.5 transition " + (count > 0 ? "bg-violet-600 text-white shadow-lg shadow-violet-200" : "bg-neutral-100 text-neutral-500")}
              >
                <ShoppingBag size={20} />
                {count > 0 && (
                  <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-black px-1 text-[10px] text-white">
                    {count}
                  </span>
                )}
              </Link>
            )}
          </div>
        </div>
      </header>

      {showBar && (
        <Link
          href="/cart"
          className="fixed inset-x-3 bottom-4 z-50 mx-auto flex max-w-md items-center justify-between rounded-2xl bg-violet-600 px-5 py-3.5 text-white shadow-xl shadow-violet-300"
          style={{ marginBottom: "env(safe-area-inset-bottom, 0px)" }}
        >
          <span className="text-sm font-black">{count} {count > 1 ? "items" : "item"}</span>
          <span className="text-sm font-black">View cart {"\u00B7"} {rs}{subtotal}</span>
        </Link>
      )}
    </>
  );
}
