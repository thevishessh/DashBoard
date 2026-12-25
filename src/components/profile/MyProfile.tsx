"use client";
import { useCallback, useEffect, useState } from "react";
import { logout } from "@/app/login/actions";
import { MODULES } from "@/config/modules";
import type { Staff } from "@/lib/auth/staff";
import { PERIODS, type Period, type Person, type PersonRow, type Profile } from "@/lib/staff/person";

export type Load<T> = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; data: T };

export const PERIOD_LABEL: Record<Period, string> = { today: "Today", week: "This week", month: "This month" };
const TOTALS = [
  { key: "verified", label: "Verified" },
  { key: "rejected", label: "Rejected" },
  { key: "all", label: "All work" },
] as const;
const NEW_PERSON: Person = { email: "", name: "", role: "staff", active: true };

export const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
export const moduleName = (id: string) => ({ staff: "Staff list", downloads: "Downloads" })[id] ?? MODULES.find((m) => m.id === id)?.label ?? id;

export async function call<T>(url: string, init?: RequestInit): Promise<{ ok: true; body: T } | { ok: false; message: string }> {
  try {
    const res = await fetch(url, { cache: "no-store", ...init });
    const body = await res.json().catch(() => ({}));
    return res.ok ? { ok: true, body } : { ok: false, message: body.error ?? "Something went wrong. Try again." };
  } catch {
    return { ok: false, message: "No connection. Check the network and try again." };
  }
}

/** The signed-in person's own work. An admin can also open anyone else's and manage the staff list. */
export default function MyProfile({ me }: { me: Staff }) {
  const [email, setEmail] = useState(me.email);
  const [load, setLoad] = useState<Load<Profile>>({ kind: "loading" });

  useEffect(() => {
    let live = true;
    setLoad({ kind: "loading" });
    call<{ profile: Profile }>(`/api/staff/profile?${new URLSearchParams({ email })}`).then((r) => {
      if (live) setLoad(r.ok ? { kind: "ready", data: r.body.profile } : { kind: "error", message: r.message });
    });
    return () => {
      live = false;
    };
  }, [email]);

  const person = load.kind === "ready" ? load.data.person : null;
  return (
    <>
      <header className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1>{email === me.email ? "My profile" : (person?.name ?? "Profile")}</h1>
          <p className="mt-1 break-words text-sm text-muted">
            {email === me.email ? `${me.name}, ${email}` : email}
            {person?.role === "admin" && ", admin"}
          </p>
        </div>
        <div className="ml-auto flex gap-2">
          {email !== me.email && (
            <button type="button" className="btn" onClick={() => setEmail(me.email)}>
              Back to my profile
            </button>
          )}
          {/* On a phone the sidebar has no Sign out. */}
          <form action={logout} className="lg:hidden">
            <button type="submit" className="btn">
              Sign out
            </button>
          </form>
        </div>
      </header>

      <div className="mt-8 space-y-5">
        {load.kind === "loading" && <div aria-busy="true" aria-label="Loading profile" className="h-48 rounded-card bg-paper-2" />}
        {load.kind === "error" && (
          <p role="alert" className="panel p-5 text-sm text-error">
            {load.message}
          </p>
        )}
        {load.kind === "ready" && <Work profile={load.data} />}
        {me.role === "admin" && (
          <StaffList
            me={me.email}
            onOpen={(e) => {
              setEmail(e);
              window.scrollTo({ top: 0 });
            }}
          />
        )}
      </div>
    </>
  );
}

function Work({ profile }: { profile: Profile }) {
  return (
    <>
      <div className="grid gap-5 md:grid-cols-3">
        {PERIODS.map((p) => (
          <section key={p} aria-labelledby={`work-${p}`} className="panel p-5 md:p-6">
            <h2 id={`work-${p}`} className="text-lg">
              {PERIOD_LABEL[p]}
            </h2>
            <dl className="mt-4 grid grid-cols-3 gap-4">
              {TOTALS.map((t) => (
                <div key={t.key} className="flex flex-col-reverse justify-end gap-1.5">
                  <dt className="text-xs text-muted">{t.label}</dt>
                  <dd className="font-display text-[2rem] font-semibold leading-none tabular-nums" data-work={`${p}-${t.key}`}>
                    {profile.tally[p][t.key].toLocaleString("en-IN")}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <section aria-labelledby="recent-head" className="panel min-w-0 p-5 md:p-6">
        <h2 id="recent-head" className="text-lg">
          Recent work
        </h2>
        {profile.recent.length === 0 ? (
          <p className="mt-3 text-sm text-ink-2">Nothing yet. Work appears here from the day personal sign-in started.</p>
        ) : (
          <Table heads={["When", "Module", "For", "Details", "Result"]} label="Recent work">
            {profile.recent.map((w, i) => (
              <tr key={i} className="border-b border-rule/70">
                <td className="whitespace-nowrap py-2.5 pr-4 text-muted">{when(w.at)}</td>
                <td className="whitespace-nowrap py-2.5 pr-4">{moduleName(w.module)}</td>
                <td className="uid whitespace-nowrap py-2.5 pr-4">{w.subject}</td>
                <td className="py-2.5 pr-4 text-ink-2">{w.detail}</td>
                <td className="py-2.5 font-medium">{w.outcome}</td>
              </tr>
            ))}
          </Table>
        )}
      </section>
    </>
  );
}

export function Table({ heads, label, children }: { heads: string[]; label: string; children: React.ReactNode }) {
  return (
    <div className="mt-3 max-h-[30rem] overflow-auto" tabIndex={0} role="region" aria-label={label}>
      <table className="w-full min-w-[640px] border-collapse text-left text-sm">
        <thead className="sticky top-0 bg-key-face text-xs text-muted">
          <tr>
            {heads.map((h) => (
              <th key={h} scope="col" className="whitespace-nowrap py-2 pr-4 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function StaffList({ me, onOpen }: { me: string; onOpen: (email: string) => void }) {
  const [load, setLoad] = useState<Load<PersonRow[]>>({ kind: "loading" });
  const [draft, setDraft] = useState<Person>(NEW_PERSON);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);

  const refresh = useCallback(async () => {
    const r = await call<{ people: PersonRow[] }>("/api/staff/people");
    setLoad(r.ok ? { kind: "ready", data: r.body.people } : { kind: "error", message: r.message });
  }, []);
  useEffect(() => {
    refresh();
  }, [refresh]);

  const reset = () => {
    setDraft(NEW_PERSON);
    setEditing(false);
  };

  async function save(p: Person) {
    const people = load.kind === "ready" ? load.data : [];
    if (!editing && people.some((x) => x.email === p.email.trim().toLowerCase())) return setMessage({ error: true, text: "This email is already on the list. Use Edit in its row." });
    setSaving(true);
    setMessage(null);
    const r = await call<{ people: PersonRow[] }>("/api/staff/people", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p) });
    setSaving(false);
    if (!r.ok) return setMessage({ error: true, text: r.message });
    setLoad({ kind: "ready", data: r.body.people });
    setMessage({ error: false, text: `${p.name.trim()} saved.` });
    reset();
  }

  const self = editing && draft.email === me;
  return (
    <section aria-labelledby="staff-head" className="panel min-w-0 p-5 md:p-6">
      <h2 id="staff-head" className="text-lg">
        Staff
      </h2>
      <p className="mt-1.5 text-sm text-muted">Only people on this list can sign in. Only admins see this list and other people&apos;s work.</p>

      <form
        aria-label={editing ? `Edit ${draft.email}` : "Add a person"}
        className="mt-5 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          save(draft);
        }}
      >
        <label className="min-w-0 flex-1 basis-48 text-xs text-muted">
          Name
          <input className="control mt-1 block w-full px-3" required maxLength={60} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </label>
        <label className="min-w-0 flex-1 basis-64 text-xs text-muted">
          Google email
          <input className="control mt-1 block w-full px-3" type="email" required maxLength={120} readOnly={editing} value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
        </label>
        <label className="text-xs text-muted">
          Role
          <select className="control mt-1 block px-3" disabled={self} value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value as Person["role"] })}>
            <option value="staff">Staff</option>
            <option value="admin">Admin</option>
          </select>
        </label>
        {editing && (
          <label className="text-xs text-muted">
            Sign-in
            <select className="control mt-1 block px-3" disabled={self} value={draft.active ? "on" : "off"} onChange={(e) => setDraft({ ...draft, active: e.target.value === "on" })}>
              <option value="on">Allowed</option>
              <option value="off">Turned off</option>
            </select>
          </label>
        )}
        <button type="submit" className="btn btn--primary" disabled={saving}>
          {saving ? "Saving" : editing ? "Save" : "Add"}
        </button>
        {editing && (
          <button type="button" className="btn btn--quiet" onClick={reset}>
            Cancel
          </button>
        )}
      </form>
      <p role="status" className={`mt-2 min-h-5 text-sm ${message?.error ? "text-error" : "text-ink-2"}`}>
        {message?.text}
      </p>

      {load.kind === "loading" && <div aria-busy="true" className="mt-2 h-32 rounded-input bg-paper-2" />}
      {load.kind === "error" && (
        <p role="alert" className="mt-2 text-sm text-error">
          {load.message}
        </p>
      )}
      {load.kind === "ready" && (
        <Table heads={["Name", "Email", "Role", "Sign-in", "Work this month", "Actions"]} label="Staff list">
          {load.data.map((p) => (
            <tr key={p.email} className={`border-b border-rule/70 ${p.active ? "" : "text-muted"}`}>
              <th scope="row" className="py-2 pr-4 font-medium">
                {p.name}
              </th>
              <td className="py-2 pr-4">{p.email}</td>
              <td className="py-2 pr-4">{p.role === "admin" ? "Admin" : "Staff"}</td>
              <td className="py-2 pr-4">{p.active ? "Allowed" : "Turned off"}</td>
              <td className="py-2 pr-4 tabular-nums">{p.month.toLocaleString("en-IN")}</td>
              <td className="whitespace-nowrap py-2">
                <button type="button" className="btn mr-2 h-8 px-3 text-xs" onClick={() => onOpen(p.email)} aria-label={`Open ${p.name}'s profile`}>
                  Profile
                </button>
                <button
                  type="button"
                  className="btn h-8 px-3 text-xs"
                  aria-label={`Edit ${p.name}`}
                  onClick={() => {
                    setDraft({ email: p.email, name: p.name, role: p.role, active: p.active });
                    setEditing(true);
                    setMessage(null);
                  }}
                >
                  Edit
                </button>
              </td>
            </tr>
          ))}
        </Table>
      )}
    </section>
  );
}
