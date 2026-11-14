import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';

// Animates a number from its previous value to `target` (ease-out, 900 ms). Instant with reduced motion.
export function useCountUp(target, { duration = 900, decimals = 0 } = {}) {
  const reduce = useReducedMotion();
  const [value, setValue] = useState(reduce ? target : 0);
  const from = useRef(reduce ? target : 0);

  useEffect(() => {
    if (target === null || target === undefined) return undefined;
    if (reduce) {
      from.current = target;
      const id = requestAnimationFrame(() => setValue(target));
      return () => cancelAnimationFrame(id);
    }
    const start = performance.now();
    const origin = from.current;
    let raf;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) ** 3;
      const v = origin + (target - origin) * eased;
      setValue(Number(v.toFixed(decimals)));
      if (t < 1) raf = requestAnimationFrame(tick);
      else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, decimals, reduce]);

  return value;
}
