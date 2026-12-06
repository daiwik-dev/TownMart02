export type Unit = "g" | "ml";

export const MIN_G = 50;
export const MAX_G = 10000;
export const STEP_G = 250;
export const QUICK = [250, 500, 1000, 2000];
export const QUICK_ML = [250, 500, 1000];
export const AMOUNTS = [100, 200, 250, 300, 400, 500, 750, 1000, 1500, 2000, 3000, 5000];

export const quickFor = (u: Unit) => (u === "ml" ? QUICK_ML : QUICK);
export const bigUnit = (u: Unit) => (u === "ml" ? "L" : "kg");
export const perLabel = (u: Unit) => "per " + bigUnit(u);

export function fmtWeight(n: number, u: Unit = "g") {
  if (n < 1000) return n + " " + u;
  const big = n / 1000;
  return (Number.isInteger(big) ? String(big) : String(Number(big.toFixed(2)))) + " " + bigUnit(u);
}

export function weightPrice(perBig: number, n: number) {
  return Math.round((perBig * n) / 10) / 100;
}
