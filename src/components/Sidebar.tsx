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
    <aside className="flex min-w-0 shrink-0 flex-col rounded-[22px] bg-paper py-4 lg:sticky lg:top-[14px] lg:h-[calc(100dvh-28px)] lg:w-[252px] lg:overflow-y-auto lg:rounded-[26px] lg:pt-[22px] lg:pb-[18px]">
      <div className="flex items-center gap-3 px-5 pb-3 lg:px-[26px] lg:pb-8">
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-accent font-semibold text-accent-ink">
          R
        </span>
        <div className="min-w-0">
          <p className="truncate text-[19px] font-semibold leading-tight tracking-[-0.03em]">Registrar Office</p>
          <p className="text-xs text-muted">Student services</p>
        </div>
      </div>
      <nav aria-label="Modules" className="flex gap-1 overflow-x-auto px-3 lg:flex-col lg:gap-0 lg:overflow-visible lg:px-0">
        {MODULES.map((m) =>
          m.enabled ? (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelect(m.id)}
              aria-current={active === m.id ? "page" : undefined}
              className={`rail-link relative flex shrink-0 items-center whitespace-nowrap rounded-full px-4 py-2 text-left text-[15px] lg:rounded-none lg:px-7 lg:py-2.5 ${
                active === m.id
                  ? "bg-key-face font-semibold text-ink lg:bg-transparent lg:before:absolute lg:before:inset-y-0 lg:before:left-0 lg:before:w-[5px] lg:before:rounded-r-md lg:before:bg-accent"
                  : "text-muted"
              }`}
            >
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
        <form action={logout} className="mt-auto hidden px-[26px] pt-4 lg:block">
          <button type="submit" className="btn w-full">
            Sign out
          </button>
        </form>
      )}
    </aside>
  );
}
