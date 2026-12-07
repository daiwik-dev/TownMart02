export type Fix = { lat: number; lng: number; acc: number };
export type GeoFail = { code: number };

export function bestFix(opts: { maxMs?: number; goodAcc?: number; onUpdate?: (f: Fix) => void } = {}): Promise<Fix> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject({ code: 0 } as GeoFail);
      return;
    }
    let best: Fix | null = null;
    let done = false;
    let watch: number | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const stop = () => {
      done = true;
      if (watch !== null) navigator.geolocation.clearWatch(watch);
      if (timer) clearTimeout(timer);
    };
    const finish = () => {
      if (done) return;
      stop();
      if (best) resolve(best);
      else reject({ code: 3 } as GeoFail);
    };

    timer = setTimeout(finish, opts.maxMs ?? 10000);
    watch = navigator.geolocation.watchPosition(
      (g) => {
        const f: Fix = { lat: g.coords.latitude, lng: g.coords.longitude, acc: g.coords.accuracy };
        if (!best || f.acc < best.acc) {
          best = f;
          opts.onUpdate?.(f);
        }
        if (f.acc <= (opts.goodAcc ?? 30)) finish();
      },
      (e) => {
        if (done) return;
        if (best) {
          finish();
          return;
        }
        stop();
        reject({ code: e.code } as GeoFail);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  });
}
