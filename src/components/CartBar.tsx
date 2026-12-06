"use client";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ShoppingBag } from "lucide-react";
import { useCart } from "@/lib/cart";

export default function CartBar({ freeAbove }: { freeAbove: number }) {
  const { count, subtotal } = useCart();
  const left = Math.max(0, freeAbove - subtotal);
  const pct = Math.min(100, (subtotal / freeAbove) * 100);

  return (
    <AnimatePresence>
      {count > 0 && (
        <motion.div
          initial={{ y: 100, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 100, opacity: 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 30 }}
          className="fixed bottom-0 inset-x-0 p-3 z-50"
        >
          <div className="max-w-3xl mx-auto bg-white rounded-2xl shadow-xl border border-neutral-100 p-3">
            <p className="text-xs text-center text-neutral-600 mb-2">
              {left > 0 ? (
                <>Add <b>{"\u20B9"}{left}</b> more for free delivery</>
              ) : (
                <b className="text-green-600">You got free delivery!</b>
              )}
            </p>
            <div className="h-1.5 rounded-full bg-neutral-100 mb-3 overflow-hidden">
              <div className="h-full bg-violet-600 transition-all" style={{ width: pct + "%" }} />
            </div>
            <Link
              href="/cart"
              className="flex items-center justify-between bg-violet-600 text-white rounded-xl px-4 py-3 font-semibold"
            >
              <span className="flex items-center gap-2">
                <ShoppingBag size={18} /> {count} item{count > 1 ? "s" : ""}
              </span>
              <span>{"\u20B9"}{subtotal} &nbsp; View cart</span>
            </Link>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
