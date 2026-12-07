"use client";
import { useState } from "react";
import DarkStoresTab from "./DarkStoresTab";
import DeliveryTab from "./DeliveryTab";

export default function DeliveryHub() {
  const [sub, setSub] = useState<"stores" | "charges">("stores");
  const subs = [["stores", "Dark stores"], ["charges", "Charges"]] as const;
  return (
    <div>
      <div className="flex gap-2 mb-5">
        {subs.map(([k, l]) => (
          <button
            key={k}
            onClick={() => setSub(k)}
            className={"rounded-full px-3.5 py-1.5 text-sm font-semibold border transition " + (sub === k ? "bg-neutral-900 text-white border-neutral-900" : "bg-white border-neutral-200 text-neutral-600")}
          >
            {l}
          </button>
        ))}
      </div>
      {sub === "stores" ? <DarkStoresTab /> : <DeliveryTab />}
    </div>
  );
}
