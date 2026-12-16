"use client";
import { useEffect, useRef, useState } from "react";

type PublicState = { current: number | null; queue: number[] };

/** The digital standee: the token at the desk, the next few, and a spoken call when it changes. */
export default function Standee() {
  const [s, setS] = useState<PublicState | null>(null);
  const [sound, setSound] = useState(false);
  const last = useRef<number | null | undefined>(undefined);
  const soundRef = useRef(false);

  useEffect(() => {
    const tick = () =>
      fetch("/api/queue", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((j: PublicState) => {
          setS(j);
          if (j.current && j.current !== last.current) {
            if (last.current !== undefined && soundRef.current && "speechSynthesis" in window) {
              speechSynthesis.cancel();
              speechSynthesis.speak(new SpeechSynthesisUtterance(`Token number ${j.current}, please come in for document verification.`));
            }
          }
          last.current = j.current;
        })
        .catch(() => {});
    tick();
    const t = setInterval(tick, 3000);
    return () => clearInterval(t);
  }, []);

  // Browsers only allow speech after a click, so one click on the screen turns announcements on.
  const enable = () => {
    soundRef.current = true;
    setSound(true);
    document.documentElement.requestFullscreen?.().catch(() => {});
  };

  return (
    <main onClick={enable} className="flex min-h-dvh cursor-pointer flex-col items-center justify-center bg-ink px-6 text-center text-paper">
      <p className="font-display text-[4vh] font-medium opacity-80">Document verification: now serving</p>
      <p className="font-display text-[38vh] font-semibold leading-none tabular-nums">{s?.current ?? "–"}</p>
      <p className="text-[4vh]">{s?.current ? "Please go inside" : "No one waiting"}</p>
      {s && s.queue.length > 0 && (
        <p className="mt-[5vh] text-[3.2vh] opacity-90">
          Next:{" "}
          {s.queue.slice(0, 6).map((t) => (
            <span key={t} className="mx-[0.6vh] inline-block rounded-input bg-paper/15 px-[2vh] py-[0.6vh] font-medium tabular-nums">{t}</span>
          ))}
          {s.queue.length > 6 && ` +${s.queue.length - 6} more`}
        </p>
      )}
      {!sound && <p className="fixed bottom-[2vh] text-[2vh] opacity-60">Click once anywhere to turn on voice announcements</p>}
    </main>
  );
}
