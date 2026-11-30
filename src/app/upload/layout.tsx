import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Upload documents | Registrar Office",
  description: "Upload your admission documents for verification before visiting the Registrar Office.",
};

// Public page opened from the QR code: the same phone-first column as the other student pages.
export default function UploadLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-paper">
      <header className="border-b border-rule bg-paper-2">
        <div className="mx-auto max-w-[40rem] px-5 py-4">
          <p className="font-display text-lg leading-tight tracking-[-0.02em]">Registrar Office</p>
          <p className="text-xs text-muted">Online document verification</p>
        </div>
      </header>
      <main className="mx-auto max-w-[40rem] px-5 pt-8 pb-16">{children}</main>
    </div>
  );
}
