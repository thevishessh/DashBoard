import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Verification token | Registrar Office",
  description: "Tick your documents and take a token for document verification.",
};

// Public page opened from the QR code: the same phone-first column as the request form.
export default function QueueLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-paper">
      <header className="border-b border-rule bg-paper-2">
        <div className="mx-auto max-w-[40rem] px-5 py-4">
          <p className="font-display text-lg leading-tight tracking-[-0.02em]">Registrar Office</p>
          <p className="text-xs text-muted">Document verification</p>
        </div>
      </header>
      <main className="mx-auto max-w-[40rem] px-5 pt-8 pb-16">{children}</main>
    </div>
  );
}
