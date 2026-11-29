import { useEffect, useRef, useState } from "react";

export function countdownParts(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    d: Math.floor(total / 86400),
    h: Math.floor((total % 86400) / 3600),
    m: Math.floor((total % 3600) / 60),
    s: total % 60
  };
}

/**
 * Ticks every second toward `iso`. Returns { d, h, m, s } (all zeros without a target).
 * `onExpire` fires once when the target is reached (ranking reloads at reset time).
 */
export function useCountdown(iso, onExpire) {
  const target = iso ? new Date(iso).getTime() : 0;
  const [now, setNow] = useState(() => Date.now());
  const expireRef = useRef(onExpire);

  useEffect(() => {
    expireRef.current = onExpire;
  });

  useEffect(() => {
    if (!target) return undefined;
    setNow(Date.now());
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= target) {
        clearInterval(t);
        if (expireRef.current) expireRef.current();
      }
    }, 1000);
    return () => clearInterval(t);
  }, [target]);

  return countdownParts(target ? target - now : 0);
}
