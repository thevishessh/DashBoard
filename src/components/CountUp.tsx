"use client";
import { useLayoutEffect, useRef, useState } from "react";

/**
 * A number that counts up from 0 when it first appears (about 1 second, easing out), then
 * moves from its old value to a new one when the data changes. The server renders the final
 * value, so it reads right without scripts; reduced motion shows it straight away.
 */
export default function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const at = useRef(0); // the number on screen now; a repeated effect (React dev mode) starts from here

  // Layout effect: resets to the start value before the first paint, so the final number never flashes.
  useLayoutEffect(() => {
    const start = at.current;
    const show = (v: number) => {
      at.current = v;
      setShown(v);
    };
    if (start === value || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      show(value);
      return;
    }
    const t0 = performance.now();
    const ms = 1000;
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      show(Math.round(start + (value - start) * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    show(start);
    raf = requestAnimationFrame(tick);
    // Background tabs pause animation frames; the timer still lands the real number.
    const done = setTimeout(() => {
      cancelAnimationFrame(raf);
      show(value);
    }, ms + 150);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(done);
    };
  }, [value]);

  return <>{shown.toLocaleString("en-IN")}</>;
}
