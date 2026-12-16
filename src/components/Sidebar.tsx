"use client";
import { logout } from "@/app/login/actions";
import { COMING_SOON_LABEL, MODULES, type ModuleId } from "@/config/modules";

export default function Sidebar({
  active,
  onSelect,
  canSignOut = false,
}: {
  active: ModuleId;
  onSelect: (id: ModuleId) => void;
  canSignOut?: boolean;
}) {
  return (
    <aside className="flex min-w-0 shrink-0 flex-col bg-graphite text-graphite-ink lg:sticky lg:top-0 lg:h-dvh lg:w-[248px]">
      <div className="px-5 pt-5 pb-4 lg:pt-6 lg:pb-8">
        <p className="font-display text-lg font-semibold leading-tight tracking-[-0.02em] text-graphite-ink">Registrar Office</p>
        <p className="text-xs text-graphite-muted">Student services</p>
      </div>
      <nav aria-label="Modules" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible">
        {MODULES.map((m) =>
          m.enabled ? (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelect(m.id)}
              aria-current={active === m.id ? "page" : undefined}
              className={`rail-link flex h-9 shrink-0 items-center whitespace-nowrap rounded-input px-3 text-left text-sm ${
                active === m.id ? "bg-graphite-2 font-medium text-graphite-ink shadow-[inset_3px_0_0_var(--color-accent-2)]" : "text-graphite-muted"
              }`}
            >
              {m.label}
            </button>
          ) : (
            <div
              key={m.id}
              aria-disabled="true"
              className="flex shrink-0 cursor-not-allowed flex-col justify-center whitespace-nowrap rounded-input px-3 py-1.5 text-sm leading-tight text-graphite-muted"
            >
              <span>{m.label}</span>
              <span className="text-xs">{COMING_SOON_LABEL}</span>
            </div>
          ),
        )}
      </nav>
      {canSignOut && (
        <form action={logout} className="mt-auto hidden border-t border-graphite-2 px-5 py-4 lg:block">
          <button type="submit" className="rounded-[4px] text-sm text-graphite-muted underline underline-offset-2 hover:text-graphite-ink">
            Sign out
          </button>
        </form>
      )}
    </aside>
  );
}
