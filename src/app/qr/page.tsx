import type { Metadata } from "next";
import { headers } from "next/headers";
import QRCode from "qrcode";
import PrintButton from "@/components/requests/PrintButton";
import { notFound } from "next/navigation";
import { getStaff } from "@/lib/auth/staff";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "QR poster | Registrar Office" };

/** The public address of a student form: an explicit setting, the production domain, or this host. */
async function formUrl(path: string): Promise<string> {
  if (/^https:/.test(path)) return path;
  if (process.env.PUBLIC_SITE_URL) return `${process.env.PUBLIC_SITE_URL.replace(/\/$/, "")}${path}`;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}${path}`;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}${path}`;
}

// ?for=queue prints the verification token poster; anything else the complaints poster.
const POSTERS = {
  request: {
    path: "/request",
    back: ["/?view=complaints", "Back to requests"],
    title: "Raise a complaint or request",
    lead: "Scan with your phone camera, fill in your UID and the issue, and keep the reference you get.",
    foot: "Use the same page to check the status of a request with your reference and UID.",
  },
  queue: {
    path: "/queue",
    back: ["/?view=queue", "Back to the queue"],
    title: "Document verification token",
    lead: "Scan with your phone camera, enter your UID and tick the documents you have. Wait until your token shows on the screen.",
    foot: "Keep your originals and one photocopy of each document ready.",
  },
  form: {
    path: "https://docs.google.com/forms/d/1pWsaJnc3mz25zBzNGdwACVleV2nCbtToc0ghBbX81Ek/viewform",
    back: ["/?view=forms", "Back to form submissions"],
    title: "Submit your documents",
    lead: "Scan with your phone camera, sign in with your Google account, fill in your details and upload each document.",
    foot: "Upload clear photos or PDFs. The office will check them and contact you if anything is missing.",
  },
} as const;

export default async function QrPosterPage({ searchParams }: { searchParams: Promise<{ for?: string }> }) {
  if (!(await getStaff())) notFound();

  const which = (await searchParams).for;
  const poster = which === "queue" ? POSTERS.queue : which === "form" ? POSTERS.form : POSTERS.request;
  const url = await formUrl(poster.path);
  // Plain black on white scans most reliably on every phone camera.
  const svg = await QRCode.toString(url, { type: "svg", errorCorrectionLevel: "M", margin: 0 });

  return (
    <main className="mx-auto max-w-[44rem] px-5 py-10 print:max-w-none print:p-0">
      <div className="mb-8 flex flex-wrap items-center gap-3 print:hidden">
        <a href={poster.back[0]} className="btn btn--quiet">
          {poster.back[1]}
        </a>
        <PrintButton />
        <p className="w-full text-sm text-muted">
          Print on A4. The code opens <span className="uid">{url}</span>
        </p>
        {/^https?:\/\/(localhost|127\.|192\.168\.|10\.)/.test(url) && (
          <p role="alert" className="w-full rounded-input border border-error/40 bg-paper-2 px-3 py-2 text-sm text-error">
            This code points to this computer, so students&apos; phones cannot open it. Deploy the student form first, then set
            PUBLIC_SITE_URL to its address and print again.
          </p>
        )}
      </div>

      <article className="rounded-card border border-rule bg-paper p-10 text-center print:rounded-none print:border-0 print:p-0">
        <p className="font-display text-lg tracking-[-0.02em]">Registrar Office</p>
        <h1 className="mx-auto mt-6 max-w-[16ch] text-[2.6rem] leading-[1.05]">{poster.title}</h1>
        <p className="mx-auto mt-4 max-w-[36ch] text-lg text-ink-2">{poster.lead}</p>
        <div
          role="img"
          aria-label={`QR code that opens ${url}`}
          className="mx-auto mt-10 w-[min(70vw,320px)] [&>svg]:h-auto [&>svg]:w-full"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
        <p className="uid mt-8 text-md text-ink-2">{url.replace(/^https?:\/\//, "")}</p>
        <p className="mx-auto mt-8 max-w-[40ch] text-sm text-muted">{poster.foot}</p>
      </article>
    </main>
  );
}
