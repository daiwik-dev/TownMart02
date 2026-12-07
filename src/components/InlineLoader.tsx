import { ShoppingBag } from "lucide-react";

export default function InlineLoader({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="py-12 flex flex-col items-center gap-4">
      <div className="relative">
        <span className="absolute inset-0 rounded-2xl bg-violet-300/50 animate-ping" />
        <div className="tm-bob relative w-14 h-14 rounded-2xl bg-violet-600 text-white flex items-center justify-center shadow-lg shadow-violet-200">
          <ShoppingBag size={24} />
        </div>
      </div>
      <p className="text-sm font-bold text-violet-700">{label}</p>
      <div className="w-full max-w-sm space-y-2.5">
        <div className="tm-shimmer h-3 rounded-full" />
        <div className="tm-shimmer h-3 rounded-full w-5/6" />
        <div className="tm-shimmer h-3 rounded-full w-2/3" />
      </div>
    </div>
  );
}
