import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginMascot } from "@/components/mascot/Mascot";
import LoginForm from "@/components/auth/LoginForm";
import { googleLogin, signInRequired } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Registrar Office" };
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  google: "Google sign-in did not finish. Try again.",
  "not-listed": "This email is not on the staff list. Sign in with your office email, or ask the Registrar Office to add you.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  if (!signInRequired()) redirect("/");
  const { next, error } = await searchParams;
  return (
    <main className="deck grid min-h-dvh place-items-center px-5 py-16">
      <div className="panel panel--lit w-full max-w-[26rem] p-7 sm:p-9">
      <p className="font-display text-lg tracking-[-0.02em]">Registrar Office</p>
      <h1 className="mt-1">Dashboard</h1>
      <div className="mt-8">
        {error && ERRORS[error] && (
          <p role="alert" className="mb-4 text-sm text-error">
            {ERRORS[error]}
          </p>
        )}
        {googleLogin() ? (
          <a href={`/api/auth/google?${new URLSearchParams({ next: next ?? "/" })}`} className="btn btn--primary h-11 w-full justify-center">
            Sign in with Google
          </a>
        ) : (
          <LoginForm next={next ?? "/"} />
        )}
      </div>
      <p className="mt-10 text-sm">
        <a href="/request" className="text-accent-deep underline underline-offset-2 hover:text-ink">
          Students: raise a request here
        </a>
      </p>
      </div>
      <LoginMascot />
    </main>
  );
}
