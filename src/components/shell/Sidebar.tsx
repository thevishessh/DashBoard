"use client";
import { logout } from "@/app/login/actions";
import { COMING_SOON_LABEL, MODULES, type ModuleId } from "@/config/modules";

const ICONS: Record<ModuleId, string> = {
  overview: "M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z",
  verification: "M12 3l7 3v5c0 4.6-2.9 8-7 10-4.1-2-7-5.4-7-10V6zM9 12l2 2 4-4.5",
  forms: "M14 3H6v18h12V7zM14 3v4h4M12 17v-6M9.5 13.5 12 11l2.5 2.5",
  queue: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 19c.4-3 2.6-4.5 5.5-4.5s5.1 1.5 5.500 4.5M16 5.500a3 3 0 0 1 0 5M17.500 14.800c1.800.6 2.800 2 3 4.200",
  complaints: "M4 5h16v11H9l-5 4zM8 9h8M8 12h5",
  "id-cards": "M3 5h18v14H3zM8.500 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM5.500 16c.3-1.500 1.400-2.200 3-2.200s2.700.7 3 2.200M14.500 9.500h4M14.500 13h4",
  profile: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c.6-3.600 3.600-5.500 7.500-5.500s6.900 1.900 7.500 5.500",
};

export default function Sidebar({
  active,
  onSelect,
  person,
  canSignOut = false,
}: {
  active: ModuleId;
  onSelect: (id: ModuleId) => void;
  /** The person signed in, when everyone has their own sign-in. */
  person?: string;
  canSignOut?: boolean;
}) {
  return (
    <aside className="flex min-w-0 shrink-0 flex-col panel py-4 lg:sticky lg:top-4 lg:h-[calc(100dvh-32px)] lg:w-[256px] lg:overflow-y-auto lg:py-5">
      <div className="flex items-center gap-3 px-5 pb-3 lg:pb-7">
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-accent font-semibold text-accent-ink">
          R
        </span>
        <div className="min-w-0">
          <p className="truncate font-display text-[17px] font-semibold leading-tight">Registrar Office</p>
          <p className="text-xs text-muted">Student services</p>
        </div>
      </div>
      <nav aria-label="Modules" className="flex gap-1 overflow-x-auto px-3 [scrollbar-width:none] lg:flex-col lg:overflow-visible">
        {MODULES.filter((m) => m.id !== "profile" || person).map((m) =>
          m.enabled ? (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelect(m.id)}
              aria-current={active === m.id ? "page" : undefined}
              className={`rail-link flex shrink-0 items-center gap-3 whitespace-nowrap rounded-input px-3 py-2.5 text-left text-sm ${
                active === m.id ? "bg-accent-soft font-semibold text-accent-deep" : "text-ink-2"
              }`}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[19px] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
                <path d={ICONS[m.id]} />
              </svg>
              {m.label}
            </button>
          ) : (
            <div key={m.id} aria-disabled="true" className="flex shrink-0 cursor-not-allowed flex-col justify-center whitespace-nowrap px-4 py-1.5 text-sm leading-tight text-muted lg:px-7">
              <span>{m.label}</span>
              <span className="text-xs">{COMING_SOON_LABEL}</span>
            </div>
          ),
        )}
      </nav>
      {canSignOut && (
        <form action={logout} className="mt-auto hidden px-4 pt-4 lg:block">
          {person && (
            <p className="mb-3 truncate text-sm text-ink-2" title={person}>
              {person}
            </p>
          )}
          <button type="submit" className="btn w-full">
            Sign out
          </button>
        </form>
      )}
    </aside>
  );
}
