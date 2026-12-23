"use client";
import { useEffect, useRef, useState } from "react";
import type { RequestRow } from "@/lib/requests/repo";
import type { SubmissionSummary } from "@/lib/forms/submissions";
import { SAY } from "./say";
import antennaLeft from "./veri/antenna-left.webp";
import antennaRight from "./veri/antenna-right.webp";
import arm from "./veri/arm.webp";
import body from "./veri/body.webp";
import head from "./veri/head.webp";
import lids from "./veri/lids.webp";
import paper1 from "./veri/paper-1.webp";
import paper2 from "./veri/paper-2.webp";
import paper3 from "./veri/paper-3.webp";

const WORD_MS = 3_500;
const HELLO_MS = 6_000;
const LOOK_WITHIN = 480; // px from the mascot
const GESTURES = ["veri-slam", "veri-jump", "veri-shake"]; // in globals.css
const GREETED_KEY = "veri.greeted";
const STILL_KEY = "veri.still";

/** One part of the picture. Every part is the full picture size, so they line up when stacked. */
const Part = ({ src, move = "" }: { src: { src: string }; move?: string }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={src.src} alt="" width={560} height={560} draggable={false} className={`veri-part ${move}`} />
);

function Art() {
  return (
    <>
      <Part src={paper1} move="veri-paper-1" />
      <Part src={paper2} move="veri-paper-2" />
      <Part src={paper3} move="veri-paper-3" />
      <span className="veri-part veri-hop">
        <span className="veri-part veri-bob">
          {/* The body sits between the antennae and the head, so the head's turn is applied to both. */}
          <span className="veri-part veri-look">
            <span className="veri-part veri-head">
              <Part src={antennaLeft} move="veri-antenna-left" />
              <Part src={antennaRight} move="veri-antenna-right" />
            </span>
          </span>
          <Part src={body} />
          <Part src={arm} move="veri-arm" />
          <span className="veri-part veri-look">
            <span className="veri-part veri-head">
              <Part src={head} />
              <Part src={lids} move="veri-lids" />
            </span>
          </span>
        </span>
      </span>
    </>
  );
}

/** Turns the head towards a cursor that comes near; it faces front again when the cursor leaves. */
function useLook() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const el = ref.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width * 0.45);
        const dy = e.clientY - (r.top + r.height * 0.33);
        const far = Math.hypot(dx, dy) > LOOK_WITHIN;
        const part = (d: number) => (far ? 0 : Math.max(-1, Math.min(1, d / 160))).toFixed(2);
        el.style.setProperty("--look-x", part(dx));
        el.style.setProperty("--look-y", part(dy));
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);
  return ref;
}

/** The sign-in page: only the picture. Signing in again is greeted again. */
export function LoginMascot() {
  const look = useLook();
  useEffect(() => {
    try {
      sessionStorage.removeItem(GREETED_KEY);
    } catch {}
  }, []);
  return (
    <div ref={look} aria-hidden="true" className="veri veri--big pointer-events-none">
      <Art />
    </div>
  );
}

type Go = "forms" | "queue" | "complaints" | "verification";
type Task = { go: Go; count: number; label: string };

type Forms = { students: SubmissionSummary[]; stale: boolean };

async function read<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

/** Veri on the staff dashboard: greets by name, says a status when it changes, and lists the waiting work on a click. */
export default function Mascot({ name = "", pendingInSheet, onGo }: { name?: string; pendingInSheet: number; onGo: (go: Go) => void }) {
  const look = useLook();
  const [words, setWords] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [still, setStill] = useState(false);
  const opened = useRef(0);
  const word = words[0] ?? "";
  const hello = word.startsWith("Hello");

  useEffect(() => {
    const onSay = (e: Event) => setWords((e as CustomEvent<string[]>).detail);
    window.addEventListener(SAY, onSay);
    try {
      setStill(localStorage.getItem(STILL_KEY) === "1");
      if (!sessionStorage.getItem(GREETED_KEY)) {
        sessionStorage.setItem(GREETED_KEY, "1");
        setWords([name ? `Hello, ${name}` : "Hello"]);
      }
    } catch {}
    return () => window.removeEventListener(SAY, onSay);
  }, [name]);

  useEffect(() => {
    if (!word) return;
    // The same word again (two documents verified in a row) repeats its gesture.
    if (!still)
      for (const a of look.current?.getAnimations({ subtree: true }) ?? [])
        if (a instanceof CSSAnimation && GESTURES.includes(a.animationName)) a.play();
    const t = window.setTimeout(() => setWords((q) => q.slice(1)), hello ? HELLO_MS : WORD_MS);
    return () => window.clearTimeout(t);
  }, [words, word, hello, look, still]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !look.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open, look]);

  async function toggle() {
    setOpen(!open);
    if (open) return;
    setTasks(null);
    const visit = ++opened.current;
    const [forms, queue, complaints] = await Promise.all([
      read<Forms>("/api/staff/forms"),
      // The public count: the staff one also calls the next student to the desk.
      read<{ queue: number[]; current: number | null }>("/api/queue"),
      read<{ requests: RequestRow[] }>("/api/staff/requests"),
    ]);
    const show = (f: Forms | null) => {
      if (visit !== opened.current) return; // closed and opened again since
      const all: Task[] = [
        { go: "queue", count: queue ? queue.queue.length + (queue.current ? 1 : 0) : 0, label: "in the queue today" },
        { go: "forms", count: f?.students.filter((s) => s.status === "Pending").length ?? 0, label: "forms pending" },
        { go: "complaints", count: complaints?.requests.filter((r) => r.status === "Open").length ?? 0, label: "complaints open" },
        { go: "verification", count: pendingInSheet, label: "pending in the Sheet" },
      ];
      setFailed(!f || !queue || !complaints);
      setTasks(all.filter((t) => t.count > 0));
    };
    show(forms);
    // A saved list answered at once; correct the count from the newest one. If that fails, the saved count stays.
    if (forms?.stale) show((await read<Forms>("/api/staff/forms?fresh=1")) ?? forms);
  }

  const toggleStill = () => {
    setStill(!still);
    try {
      localStorage.setItem(STILL_KEY, still ? "0" : "1");
    } catch {}
  };

  const mood = !word ? "" : hello ? "veri--hello" : word === "Verified" ? "veri--yes" : "veri--wait";
  return (
    <div ref={look} className={`veri veri--rail print:hidden ${mood} ${still ? "veri--still" : ""}`}>
      <button type="button" onClick={toggle} aria-expanded={open} aria-label="What is waiting" title="What is waiting" className="veri-button">
        <Art />
      </button>
      <p role="status" className="veri-word" hidden={open}>
        {word && <span className="veri-bubble">{word}</span>}
      </p>
      {open && (
        <div role="group" aria-label="What is waiting" className="veri-menu">
          <p className="px-3 pt-1 pb-2 text-sm font-semibold text-ink">What is waiting</p>
          {!tasks && <p className="px-3 py-2 text-sm text-muted">Checking</p>}
          {tasks?.length === 0 && !failed && <p className="px-3 py-2 text-sm text-ink-2">Nothing. All done.</p>}
          {tasks?.map((t) => (
            <button
              key={t.go}
              type="button"
              className="row-link flex w-full items-baseline gap-2 rounded-input px-3 py-2 text-left text-sm text-ink-2"
              onClick={() => {
                setOpen(false);
                onGo(t.go);
              }}
            >
              <span className="min-w-10 font-display text-md font-semibold tabular-nums text-ink">{t.count.toLocaleString("en-IN")}</span>
              {t.label}
            </button>
          ))}
          {tasks && failed && <p className="px-3 py-2 text-xs text-muted">Some counts could not be loaded.</p>}
          <button type="button" className="row-link mt-1 w-full rounded-input border-t border-rule px-3 py-2 text-left text-xs text-muted" onClick={toggleStill}>
            {still ? "Start moving" : "Stop moving"}
          </button>
        </div>
      )}
    </div>
  );
}
