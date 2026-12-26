"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";

export type Lang = "en" | "kn";
type Row = { en: string; kn: string };
const LANG_KEY = "townmart-lang";
const MISSING_KEY = "townmart-missing";

type Ctx = { lang: Lang; setLang: (l: Lang) => void };
const LangCtx = createContext<Ctx>({ lang: "en", setLang: () => {} });
export const useLang = () => useContext(LangCtx);

let CACHE: Row[] | null = null;
async function loadRows(): Promise<Row[]> {
  if (CACHE) return CACHE;
  const out: Row[] = [];
  for (let from = 0; from < 5000; from += 1000) {
    const { data, error } = await supabase.from("translations").select("en, kn").order("en").range(from, from + 999);
    if (error || !data) break;
    out.push(...(data as Row[]));
    if (data.length < 1000) break;
  }
  CACHE = out;
  return out;
}

type Pat = { re: RegExp; kn: string };
type Dict = { exact: Map<string, string>; lower: Map<string, string>; pats: Pat[] };

function build(rows: Row[]): Dict {
  const exact = new Map<string, string>();
  const lower = new Map<string, string>();
  const pats: Pat[] = [];
  for (const r of rows) {
    if (!r.en || !r.kn) continue;
    if (r.en.includes("{")) {
      const esc = r.en.replace(/[.*+?^$()|[\]\\]/g, "\\$&");
      const src = esc.replace(/\{n\}/g, "(\\d+(?:\\.\\d+)?)").replace(/\{s\}/g, "(.+?)");
      pats.push({ re: new RegExp("^" + src + "$", "i"), kn: r.kn });
    } else {
      exact.set(r.en, r.kn);
      lower.set(r.en.toLowerCase(), r.kn);
    }
  }
  return { exact, lower, pats };
}

function lookup(d: Dict, key: string): string | null {
  const hit = d.exact.get(key) ?? d.lower.get(key.toLowerCase());
  if (hit) return hit;
  for (const p of d.pats) {
    const m = key.match(p.re);
    if (m) return p.kn.replace(/\{(\d)\}/g, (_, i: string) => m[Number(i)] ?? "");
  }
  return null;
}

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT", "CODE", "NOSCRIPT"]);
const ATTRS = ["placeholder", "title", "aria-label", "alt"];

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");
  const pathname = usePathname() || "";
  const skip = /^\/(owner|shopkeeper|admin|rider)(\/|$)/.test(pathname);

  useEffect(() => {
    try { if (localStorage.getItem(LANG_KEY) === "kn") setLangState("kn"); } catch {}
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    if (lang !== "kn" || skip) return;
    let cancelled = false;
    let obs: MutationObserver | null = null;
    let dict = build(CACHE ?? []);
    const done = new WeakMap<Text, string>();
    const attrDone = new WeakMap<Element, Record<string, string>>();
    const missing = new Set<string>();
    let saveTimer: ReturnType<typeof setTimeout> | null = null;

    const collect = (key: string) => {
      if (key.length > 100 || !/[A-Za-z]{3}/.test(key) || /[@/]/.test(key) || missing.has(key)) return;
      missing.add(key);
      if (saveTimer) return;
      saveTimer = setTimeout(() => {
        saveTimer = null;
        try {
          const old = JSON.parse(localStorage.getItem(MISSING_KEY) || "[]") as string[];
          const all = Array.from(new Set([...old, ...Array.from(missing)])).slice(-300);
          localStorage.setItem(MISSING_KEY, JSON.stringify(all));
        } catch {}
      }, 3000);
    };

    const processText = (n: Text) => {
      const p = n.parentElement;
      if (!p || SKIP_TAGS.has(p.tagName) || p.closest("[data-no-translate]")) return;
      const brandRe = /^(Flash|Town)(Cart|Mart)$/i;
      if (brandRe.test((p.parentElement?.textContent ?? "").replace(/\s+/g, "")) || brandRe.test((p.textContent ?? "").replace(/\s+/g, ""))) return;
      const raw = n.nodeValue ?? "";
      if (done.get(n) === raw) return;
      const key = raw.trim();
      if (!key) return;
      const kn = lookup(dict, key);
      if (kn) {
        const out = raw.replace(key, () => kn);
        done.set(n, out);
        n.nodeValue = out;
      } else {
        collect(key);
      }
    };

    const processAttrs = (el: Element) => {
      for (const a of ATTRS) {
        const v = el.getAttribute(a);
        if (!v) continue;
        if (attrDone.get(el)?.[a] === v) continue;
        if (el.closest("[data-no-translate]")) continue;
        const kn = lookup(dict, v.trim());
        if (kn) {
          el.setAttribute(a, kn);
          attrDone.set(el, { ...(attrDone.get(el) ?? {}), [a]: kn });
        } else {
          collect(v.trim());
        }
      }
    };

    const scan = (node: Node) => {
      if (node.nodeType === 3) { processText(node as Text); return; }
      if (node.nodeType !== 1) return;
      const el = node as Element;
      processAttrs(el);
      el.querySelectorAll("[placeholder],[title],[aria-label],[alt]").forEach(processAttrs);
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let n = w.nextNode();
      while (n) { processText(n as Text); n = w.nextNode(); }
    };

    // wait a moment so the page finishes loading before text is swapped
    const start = setTimeout(() => {
      if (cancelled) return;
      scan(document.body);
      obs = new MutationObserver((muts) => {
        for (const m of muts) {
          if (m.type === "characterData") processText(m.target as Text);
          else if (m.type === "attributes") processAttrs(m.target as Element);
          else m.addedNodes.forEach(scan);
        }
      });
      obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
      loadRows().then((rows) => {
        if (cancelled) return;
        dict = build(rows);
        scan(document.body);
      });
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(start);
      obs?.disconnect();
    };
  }, [lang, skip]);

  const setLang = (l: Lang) => {
    try { localStorage.setItem(LANG_KEY, l); } catch {}
    window.location.reload();
  };

  return <LangCtx.Provider value={{ lang, setLang }}>{children}</LangCtx.Provider>;
}
