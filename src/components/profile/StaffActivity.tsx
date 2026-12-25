"use client";
import { useEffect, useState } from "react";
import { OVERALL_STATUSES, type SubmissionSummary } from "@/lib/forms/submissions";
import { PERIODS, WORK_MODULES, type Activity } from "@/lib/staff/person";
import { call, moduleName, PERIOD_LABEL, Table, when, type Load } from "./MyProfile";

const REFRESH_MS = 60_000;

/** Admins only: what everyone did, and how much. Updates by itself while the page is on screen. */
export default function StaffActivity() {
  const [period, setPeriod] = useState<string>("today");
  const [email, setEmail] = useState("");
  const [module, setModule] = useState("");
  const [load, setLoad] = useState<Load<Activity>>({ kind: "loading" });

  useEffect(() => {
    let live = true;
    const get = async () => {
      const r = await call<{ activity: Activity }>(`/api/staff/activity?${new URLSearchParams({ period, email, module })}`);
      if (live) setLoad(r.ok ? { kind: "ready", data: r.body.activity } : { kind: "error", message: r.message });
    };
    get();
    const timer = setInterval(() => document.visibilityState === "visible" && get(), REFRESH_MS);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [period, email, module]);

  // The same list as the Form submissions screen, so both show the same figures.
  const [forms, setForms] = useState<SubmissionSummary[]>([]);
  useEffect(() => {
    let live = true;
    call<{ students: SubmissionSummary[] }>("/api/staff/forms?fresh=1").then((r) => live && r.ok && setForms(r.body.students));
    return () => {
      live = false;
    };
  }, []);
  const total = (k: "verified" | "applicable") => forms.reduce((n, s) => n + s[k], 0).toLocaleString("en-IN");

  const people = load.kind === "ready" ? load.data.people : [];
  return (
    <>
      <header>
        <h1>Staff activity</h1>
        <p className="mt-1 text-sm text-muted">Everyone&apos;s work in the dashboard and the verification Sheet. Updates every minute.</p>
      </header>

      {forms.length > 0 && (
        <section aria-labelledby="forms-head" className="panel mt-6 p-5 md:p-6">
          <h2 id="forms-head" className="text-lg">
            Form submissions so far
          </h2>
          <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-4">
            {OVERALL_STATUSES.map((s) => (
              <div key={s} className="flex flex-col-reverse justify-end gap-1.5">
                <dt className="text-xs text-muted">{s}</dt>
                <dd className="font-display text-[2rem] font-semibold leading-none tabular-nums">{forms.filter((f) => f.status === s).length.toLocaleString("en-IN")}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-sm text-ink-2">
            These are students, {forms.length.toLocaleString("en-IN")} in all. Each sends many documents: {total("verified")} of {total("applicable")} documents are verified. A student stays In Progress until every document is checked.
          </p>
        </section>
      )}

      <div className="panel mt-6 flex flex-wrap items-end gap-3 p-4 md:p-5">
        <label className="text-xs text-muted">
          Period
          <select className="control mt-1 block px-3" value={period} onChange={(e) => setPeriod(e.target.value)}>
            {PERIODS.map((p) => (
              <option key={p} value={p}>
                {PERIOD_LABEL[p]}
              </option>
            ))}
            <option value="all">All time</option>
          </select>
        </label>
        <label className="min-w-0 text-xs text-muted">
          Person
          <select className="control mt-1 block max-w-full px-3" value={email} onChange={(e) => setEmail(e.target.value)}>
            <option value="">Everyone</option>
            {email && !people.some((p) => p.email === email) && <option value={email}>{email}</option>}
            {people.map((p) => (
              <option key={p.email} value={p.email}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-muted">
          Work
          <select className="control mt-1 block px-3" value={module} onChange={(e) => setModule(e.target.value)}>
            <option value="">All work</option>
            {WORK_MODULES.map((m) => (
              <option key={m} value={m}>
                {moduleName(m)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-5 space-y-5">
        {load.kind === "loading" && <div aria-busy="true" aria-label="Loading staff activity" className="h-48 rounded-card bg-paper-2" />}
        {load.kind === "error" && (
          <p role="alert" className="panel p-5 text-sm text-error">
            {load.message}
          </p>
        )}
        {load.kind === "ready" && (
          <>
            <section aria-labelledby="people-head" className="panel min-w-0 p-5 md:p-6">
              <h2 id="people-head" className="text-lg">
                Work by person
              </h2>
              <Table heads={["Name", "Form documents", "Form students", "Sheet changes", "Complaints", "Other", "Last work"]} label="Work by person">
                {people.map((p) => (
                  <tr key={p.email} className="border-b border-rule/70">
                    <th scope="row" className="py-2 pr-4 font-medium">
                      <button type="button" className="rounded-[4px] text-left underline-offset-2 hover:underline" aria-pressed={email === p.email} onClick={() => setEmail(email === p.email ? "" : p.email)}>
                        {p.name}
                      </button>
                    </th>
                    {[p.forms, p.formStudents, p.verification, p.complaints, p.other].map((n, i) => (
                      <td key={i} className={`py-2 pr-4 tabular-nums ${n ? "" : "text-muted"}`}>
                        {n.toLocaleString("en-IN")}
                      </td>
                    ))}
                    <td className="whitespace-nowrap py-2 text-muted">{p.last ? when(p.last) : "None"}</td>
                  </tr>
                ))}
              </Table>
            </section>

            <section aria-labelledby="activity-head" className="panel min-w-0 p-5 md:p-6">
              <h2 id="activity-head" className="text-lg">
                What was done
              </h2>
              {load.data.work.length === 0 ? (
                <p className="mt-3 text-sm text-ink-2">No work matches these choices.</p>
              ) : (
                <Table heads={["When", "Person", "Module", "For", "Details", "Result"]} label="What was done">
                  {load.data.work.map((w, i) => (
                    <tr key={i} className="border-b border-rule/70">
                      <td className="whitespace-nowrap py-2.5 pr-4 text-muted">{when(w.at)}</td>
                      <td className="py-2.5 pr-4 font-medium">{w.name || "Not known"}</td>
                      <td className="whitespace-nowrap py-2.5 pr-4">{moduleName(w.module)}</td>
                      <td className="uid py-2.5 pr-4">{w.subject}</td>
                      <td className="min-w-[16rem] break-words py-2.5 pr-4 text-ink-2">{w.detail}</td>
                      <td className="py-2.5 font-medium">{w.outcome}</td>
                    </tr>
                  ))}
                </Table>
              )}
              {load.data.more && <p className="mt-3 text-sm text-muted">Only the newest {load.data.work.length} are shown. Choose a shorter period or one person to see the rest.</p>}
            </section>
          </>
        )}
      </div>
    </>
  );
}
