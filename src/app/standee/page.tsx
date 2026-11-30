import type { Metadata } from "next";
import Standee from "@/components/queue/Standee";

export const metadata: Metadata = { title: "Now serving | Registrar Office" };

// Public, token numbers only: open this on the screen outside the verification room.
export default function StandeePage() {
  return <Standee />;
}
