"use client";
import { motion } from "framer-motion";
import { ShoppingBag, Zap } from "lucide-react";

export default function BrandLoader({ label = "Getting your groceries ready" }: { label?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: 0.15, duration: 0.25 }}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-violet-700 via-violet-600 to-violet-500 text-white"
    >
      <div className="absolute -right-24 -bottom-24 text-[320px] leading-none opacity-10 rotate-12 select-none">
        {"\u{1F6D2}"}
      </div>
      <div className="absolute -left-20 -top-20 w-72 h-72 rounded-full bg-white/10" />

      <div className="relative">
        <motion.span
          className="absolute inset-0 rounded-3xl bg-white/30"
          animate={{ scale: [1, 1.8], opacity: [0.5, 0] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: "easeOut" }}
        />
        <motion.div
          className="relative w-20 h-20 rounded-3xl bg-white text-violet-700 flex items-center justify-center shadow-2xl"
          animate={{ y: [0, -12, 0], rotate: [0, -5, 5, 0] }}
          transition={{ duration: 1.4, repeat: Infinity, ease: "easeInOut" }}
        >
          <ShoppingBag size={38} strokeWidth={2.2} />
          <Zap size={15} fill="currentColor" className="absolute mt-2" />
        </motion.div>
      </div>

      <p className="relative mt-7 text-3xl font-black tracking-tight">TownMart</p>
      <p className="relative mt-1 text-sm text-white/80">{label}</p>

      <div className="relative mt-6 flex gap-1.5">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="w-2 h-2 rounded-full bg-white"
            animate={{ y: [0, -8, 0], opacity: [0.5, 1, 0.5] }}
            transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }}
          />
        ))}
      </div>
    </motion.div>
  );
}
