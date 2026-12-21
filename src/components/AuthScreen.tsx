import { useEffect, useState } from "react";
import { loginUrl } from "../lib/app-mode";
import { supabase } from "../lib/supabase";

const buttonClass =
  "flex w-full items-center justify-center gap-3 py-3.5 bg-ink text-bg rounded-md text-[15px] font-semibold hover:opacity-80 active:scale-[0.99] transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 focus-visible:ring-offset-2 focus-visible:ring-offset-bg";
const linkClass =
  "text-sm text-muted underline underline-offset-4 hover:text-ink disabled:opacity-50 disabled:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 rounded-sm";

const legalLinkClass = "underline underline-offset-2 hover:text-ink";

export default function AuthScreen({ initialError }: { initialError: string | null }) {
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);

  // Going back from Google can restore this page as it was left: still busy.
  useEffect(() => {
    const reset = () => setBusy(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  const signIn = async () => {
    setError(null);
    setBusy(true);
    // On success the browser leaves for Google.
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: loginUrl(), queryParams: { prompt: "select_account" } },
    });
    if (error) {
      console.error("Google sign-in failed", error);
      setError("Google sign-in did not start. Try again.");
      setBusy(false);
    }
  };

  return (
    <div
      className="min-h-[100dvh] flex items-center justify-center bg-cover bg-center px-4 py-8 sm:px-6"
      style={{ backgroundImage: "url('/hero-bg-p-2600.jpg')" }}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-white/60 bg-white/80 p-6 text-ink shadow-[0_24px_80px_rgba(0,0,0,0.18)] backdrop-blur-xl sm:p-8"
        style={{
          "--bg": "#f5f5f3",
          "--surface": "#ffffff",
          "--ink": "#15171a",
          "--muted": "#5c626c",
          "--faint": "#676b71",
          "--rule": "#e3e4e7",
          "--rule-strong": "#c9ccd1",
          "--accent": "#0b7a5d",
        } as React.CSSProperties}
      >
        <h1 className="mb-2">
          <img src="/weekly-logo-light.svg" alt="Weekly" className="h-8 w-auto" />
        </h1>

        <p className="mb-6 text-sm text-muted">
          Sign in to your planner. If you are new, this creates your account.
        </p>

        <button type="button" onClick={() => { void signIn(); }} disabled={busy} className={buttonClass}>
          <GoogleIcon />
          Continue with Google
        </button>

        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}

        <p className="mt-4 text-[13px] leading-relaxed text-muted">
          By continuing, you agree to the <a href="/terms" className={legalLinkClass}>terms</a> and
          confirm that you are at least 16. The <a href="/privacy" className={legalLinkClass}>privacy
          policy</a> explains how your data is used. You stay signed in on this device until you sign out.
        </p>

        <div className="mt-6 border-t border-rule pt-5 text-center">
          <a href="/" className={`${linkClass} -my-3 inline-block py-3`}>Try the demo without an account</a>
        </div>
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <span className="grid size-6 flex-none place-items-center rounded-full bg-white">
      <svg viewBox="0 0 48 48" className="size-4" aria-hidden>
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
      </svg>
    </span>
  );
}
