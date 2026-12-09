import { useEffect, useState } from "react";

/** Returns a ticking timestamp so time-based UIs re-render on schedule.
 *  Pauses when the document is hidden (tab switch, minimised window) so
 *  battery and CPU are saved. The next tick fires immediately on return. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let id: number | undefined;
    const start = () => {
      stop();
      // Kick immediately so returning tabs see the freshest second.
      setNow(Date.now());
      id = window.setInterval(() => setNow(Date.now()), intervalMs);
    };
    const stop = () => {
      if (id !== undefined) {
        window.clearInterval(id);
        id = undefined;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") start();
      else stop();
    };
    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [intervalMs]);
  return now;
}
