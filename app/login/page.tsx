"use client";

import { Command, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { safeNextPath } from "@/features/auth/auth-utils";
import { createSupabaseBrowserClient, hasSupabaseConfig } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [nextPath, setNextPath] = useState("/office");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"signin" | "forgot">("signin");
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setNextPath(safeNextPath(params.get("next")));
    const urlError = params.get("error");
    if (urlError === "auth_callback_failed" || urlError === "missing_code") {
      setErrorMessage("Sign-in could not be completed. Please try again.");
    }
  }, []);

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setNoticeMessage(null);
    if (!hasSupabaseConfig) {
      setErrorMessage("Hosted authentication is not configured locally. Use Local Demo Mode below.");
      return;
    }
    setGoogleLoading(true);
    try {
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
      const { error } = await createSupabaseBrowserClient().auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo },
      });
      if (error) {
        setErrorMessage(error.message);
        setGoogleLoading(false);
      }
    } catch {
      setErrorMessage("Could not start Google sign-in. Please try again.");
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setNoticeMessage(null);

    if (!hasSupabaseConfig) {
      setErrorMessage("Hosted authentication is not configured locally. Use Local Demo Mode below.");
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMessage("Enter your email address.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createSupabaseBrowserClient();
      if (mode === "forgot") {
        const redirectTo = `${window.location.origin}/auth/callback?next=/reset-password`;
        const { error } = await supabase.auth.resetPasswordForEmail(trimmedEmail, { redirectTo });
        if (error) {
          setErrorMessage(error.message);
          return;
        }
        setNoticeMessage("Password reset link sent. Check your inbox.");
        return;
      }

      if (!password) {
        setErrorMessage("Enter your password.");
        return;
      }

      const { error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });
      if (error) {
        setErrorMessage(error.message);
        return;
      }
      router.replace(nextPath);
      router.refresh();
    } catch {
      setErrorMessage("Unable to sign in right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const signUpHref = nextPath === "/office" ? "/sign-up" : `/sign-up?next=${encodeURIComponent(nextPath)}`;

  return (
    <main className="grid min-h-screen bg-[#f4f1e8] lg:grid-cols-[1.08fr_.92fr]">
      {/* Left Brand Hero */}
      <section className="relative hidden overflow-hidden bg-[linear-gradient(145deg,#173f2b_0%,#0f2e20_100%)] p-12 text-white lg:flex lg:flex-col">
        <div className="grid-noise absolute inset-0 opacity-50" />
        <div className="absolute -bottom-48 -right-40 h-[34rem] w-[34rem] rounded-full border border-[#c8f560]/15 bg-[#c8f560]/[.045]" />
        <div className="relative flex items-center gap-2.5 text-xl font-extrabold tracking-[-.02em]">
          <div className="grid h-10 w-10 place-items-center rounded-[14px] bg-[#c8f560] text-[#173f2b] shadow-[0_12px_32px_rgba(200,245,96,.18)]">
            <Command size={21} strokeWidth={2.6} />
          </div>
          CrewVilla
        </div>
        <div className="relative my-auto max-w-lg">
          <BadgeLike>YOUR TEAM, WITH A SENSE OF PLACE</BadgeLike>
          <h1 className="mt-6 text-6xl font-bold leading-[.98] tracking-[-.065em]">
            Work feels different when you’re actually together.
          </h1>
          <p className="mt-6 max-w-md text-lg leading-8 text-white/62">
            Move through a shared office, make decisions close to the work, and keep your startup’s operating rhythm in one home.
          </p>
        </div>
        <p className="relative text-sm text-white/40">Spatial collaboration for small, ambitious teams.</p>
      </section>

      {/* Right Auth Area */}
      <section className="ambient-auth flex items-center justify-center p-5 sm:p-10">
        <div className="w-full max-w-md flex flex-col items-center">
          <div className="mb-6 flex items-center gap-2 lg:hidden">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-[#173f2b] text-[#c8f560]">
              <Command size={19} />
            </div>
            <span className="font-extrabold tracking-tight text-xl text-[#173f2b]">CrewVilla</span>
          </div>

          <div className="w-full rounded-[24px] border border-black/10 bg-[#fffdf7] p-7 shadow-panel sm:p-8">
            <div className="text-center">
              <h2 className="text-2xl font-extrabold tracking-tight text-[#173f2b]">
                {mode === "signin" ? "Sign in to CrewVilla" : "Reset your password"}
              </h2>
              <p className="mt-1.5 text-sm text-[#68736b]">
                {mode === "signin"
                  ? "Welcome back — step into your team’s headquarters."
                  : "Enter your email and we’ll send a recovery link."}
              </p>
            </div>

            {mode === "signin" && (
              <>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={googleLoading || submitting}
                  className="mt-6 flex h-11 w-full items-center justify-center gap-3 rounded-xl border border-black/10 bg-white text-sm font-semibold text-neutral-800 transition-colors hover:bg-black/[.02] disabled:opacity-60"
                >
                  {googleLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                    </svg>
                  )}
                  Continue with Google
                </button>

                <div className="my-5 flex items-center gap-3">
                  <div className="h-px flex-1 bg-black/10" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-black/40">or</span>
                  <div className="h-px flex-1 bg-black/10" />
                </div>
              </>
            )}

            <form className={mode === "forgot" ? "mt-6 space-y-4" : "space-y-4"} onSubmit={handleSubmit}>
              <label className="block text-sm font-semibold text-[#17211b]">
                Email address
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="mt-1.5 h-11 w-full rounded-xl border border-black/10 bg-white px-3.5 text-sm outline-none focus:border-[#4b7a5e]"
                />
              </label>

              {mode === "signin" && (
                <label className="block text-sm font-semibold text-[#17211b]">
                  <span className="flex items-center justify-between">
                    Password
                    <button
                      type="button"
                      onClick={() => {
                        setMode("forgot");
                        setErrorMessage(null);
                        setNoticeMessage(null);
                      }}
                      className="text-xs font-semibold text-[#4b7a5e] hover:underline"
                    >
                      Forgot password?
                    </button>
                  </span>
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="mt-1.5 h-11 w-full rounded-xl border border-black/10 bg-white px-3.5 text-sm outline-none focus:border-[#4b7a5e]"
                  />
                </label>
              )}

              {errorMessage && (
                <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs font-medium text-red-800">
                  {errorMessage}
                </p>
              )}

              {noticeMessage && (
                <p role="status" className="rounded-xl bg-emerald-50 p-3 text-xs font-medium text-emerald-900">
                  {noticeMessage}
                </p>
              )}

              <Button
                type="submit"
                disabled={submitting || googleLoading}
                className="h-11 w-full bg-[#173f2b] font-semibold text-[#c8f560] hover:bg-[#205339]"
              >
                {submitting
                  ? mode === "signin"
                    ? "Signing in…"
                    : "Sending link…"
                  : mode === "signin"
                    ? "Continue"
                    : "Send reset link"}
              </Button>
            </form>

            <div className="mt-6 text-center text-xs text-[#68736b]">
              {mode === "forgot" ? (
                <button
                  type="button"
                  onClick={() => {
                    setMode("signin");
                    setErrorMessage(null);
                    setNoticeMessage(null);
                  }}
                  className="font-semibold text-[#173f2b] hover:underline"
                >
                  &larr; Back to sign in
                </button>
              ) : (
                <>
                  Don’t have an account?{" "}
                  <Link href={signUpHref} className="font-semibold text-[#173f2b] hover:underline">
                    Sign up
                  </Link>
                </>
              )}
            </div>
          </div>

          {/* Quick Demo Bypass for local evaluation only */}
          {!hasSupabaseConfig && (
            <div className="mt-4 text-center">
              <a
                href="/office?demo=true"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#173f2b]/70 hover:text-[#173f2b] hover:underline transition-colors"
              >
                Continue without signing in (Local Demo Mode) &rarr;
              </a>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}

function BadgeLike({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold tracking-wider text-[#c8f560]">
      {children}
    </span>
  );
}
