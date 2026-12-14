import Link from "next/link";

// Set this to false if your logo picture already contains the words "FlashCart"
const SHOW_LOGO = false;

export default function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" aria-label="FlashCart home" className="flex shrink-0 items-center gap-2 sm:gap-2.5">
      {SHOW_LOGO && (
        <img
          src="/icons/icon-192.png"
          alt=""
          width={44}
          height={44}
          className={(compact ? "h-8 w-8" : "h-9 w-9 sm:h-11 sm:w-11") + " rounded-xl object-contain"}
        />
      )}
      <span
        className={(compact ? "text-2xl" : "text-[26px] sm:text-[34px]") + " font-extrabold leading-none tracking-tight text-violet-700"}
        style={{ fontFamily: "var(--font-brand), system-ui, sans-serif" }}
      >
        Flash<span className="text-neutral-900">Cart</span>
      </span>
    </Link>
  );
}

