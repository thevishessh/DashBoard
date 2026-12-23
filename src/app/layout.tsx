import type { Metadata } from "next";
import { JetBrains_Mono, Oxanium, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

// Self-hosted at build time; tokens.css reads these variables first in --font-display, --font-body and --font-outlier.
const body = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-face-body" });
const display = Oxanium({ subsets: ["latin"], weight: ["500", "600"], variable: "--font-face-display" }); // figures and heads on the staff deck
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-face-mono" });

export const metadata: Metadata = {
  title: "Overview | Registrar Office",
  description: "Registrar Office dashboard: document verification and student complaints and requests.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${body.variable} ${display.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
