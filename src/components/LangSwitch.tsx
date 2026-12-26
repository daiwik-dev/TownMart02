"use client";
import { useLang } from "@/lib/i18n";

export default function LangSwitch() {
  const { lang, setLang } = useLang();
  const kn = lang === "kn";
  return (
    <button
      data-no-translate
      onClick={() => setLang(kn ? "en" : "kn")}
      aria-label="Language"
      className="shrink-0 whitespace-nowrap rounded-xl bg-violet-50 px-3 py-2.5 text-sm font-black text-violet-700 transition hover:bg-violet-100"
    >
      {kn ? (
        <>
          <span className="hidden lg:inline">Switch to English</span>
          <span className="lg:hidden">EN</span>
        </>
      ) : (
        <>
          <span className="hidden lg:inline">{"\u0C95\u0CA8\u0CCD\u0CA8\u0CA1\u0C95\u0CCD\u0C95\u0CC6 \u0CAC\u0CA6\u0CB2\u0CBF\u0CB8\u0CBF"}</span>
          <span className="lg:hidden">{"\u0C95\u0CA8\u0CCD\u0CA8\u0CA1"}</span>
        </>
      )}
    </button>
  );
}
