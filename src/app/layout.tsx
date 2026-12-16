import type { Metadata } from "next";
import { Familjen_Grotesk, IBM_Plex_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

// Self-hosted at build time; tokens.css reads these variables first in --font-display, --font-body and --font-outlier.
const display = Familjen_Grotesk({ subsets: ["latin"], weight: ["500", "600"], variable: "--font-face-display" });
const body = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-face-body" });
const mono = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-face-mono" });

export const metadata: Metadata = {
  title: "Overview | Registrar Office",
  description: "Registrar Office dashboard: document verification and student complaints and requests.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
