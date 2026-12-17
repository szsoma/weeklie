import { useEffect, useState } from "react";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { loginUrl } from "../lib/app-mode";
import { MIN_PASSWORD_LENGTH, validateNewPassword } from "../lib/password";
import { supabase } from "../lib/supabase";

const inputClass =
  "w-full bg-transparent border-b border-rule-strong outline-none py-2.5 text-[17px] placeholder:text-faint focus-visible:outline-none focus-visible:bg-ink/[0.03] transition-colors";
const buttonClass =
  "w-full py-3.5 bg-ink text-bg rounded-md font-mono text-[14px] uppercase hover:opacity-80 active:scale-[0.99] transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 focus-visible:ring-offset-2 focus-visible:ring-offset-bg";
const linkClass =
  "text-sm text-muted underline underline-offset-4 hover:text-ink disabled:opacity-50 disabled:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 rounded-sm";

// Supabase allows one recovery email per address per minute by default.
const RESEND_COOLDOWN_SECONDS = 60;

type Props =
  | { mode?: "sign-in"; initialError?: string | null }
  | { mode: "new-password"; onPasswordSet: () => void };

export default function AuthScreen(props: Props) {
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

        {props.mode === "new-password" ? (
          <NewPasswordForm onPasswordSet={props.onPasswordSet} />
        ) : (
          <AccountForm initialError={props.initialError ?? null} />
        )}

        {props.mode !== "new-password" && (
          <div className="mt-6 border-t border-rule pt-5 text-center">
            <a href="/" className={linkClass}>Try the demo without an account</a>
          </div>
        )}
      </div>
    </div>
  );
}

type View = "sign-in" | "sign-up" | "forgot";

const COPY: Record<View, { intro: string; submit: string }> = {
  "sign-in": { intro: "Sign in to your planner.", submit: "Sign in" },
  "sign-up": { intro: "Create an account to keep your own planner.", submit: "Create account" },
  forgot: { intro: "We will email you a link to set a new password.", submit: "Send link" },
};

const CONNECTION_ERROR = "Could not connect. Please try again.";

const describeError = (error: { message: string }) =>
  isAuthRetryableFetchError(error) ? CONNECTION_ERROR : error.message;

function AccountForm({ initialError }: { initialError: string | null }) {
  const [view, setView] = useState<View>("sign-in");
  const [emailInput, setEmailInput] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(initialError);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const show = (next: View) => {
    setView(next);
    setPassword("");
    setError(null);
    setNotice(null);
  };

  const signIn = async (email: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (!error) return;
    setPassword("");
    if (error.code === "invalid_credentials") {
      setError("Wrong email or password.");
    } else if (error.code === "email_not_confirmed") {
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: loginUrl() },
      });
      if (resendError) setError("Confirm your email first. Use the link we sent you.");
      else setNotice("Confirm your email first. We sent you a new link.");
    } else {
      setError(describeError(error));
    }
  };

  const signUp = async (email: string) => {
    const invalid = validateNewPassword(password);
    if (invalid) return setError(invalid);
    const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: loginUrl() } });
    if (error) {
      setError(error.code === "signup_disabled" ? "New accounts are not open yet." : describeError(error));
    } else if (!data.session) {
      setPassword("");
      setNotice("Check your email to confirm your account.");
    }
  };

  const sendReset = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: loginUrl() });
    if (error && isAuthRetryableFetchError(error)) return setError(CONNECTION_ERROR);
    // Other errors can differ for known emails, so they are only logged.
    if (error) console.error("Password reset failed", error);
    setNotice("If there is an account for this email, we sent it a link to set a new password.");
    setCooldown(RESEND_COOLDOWN_SECONDS);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const email = emailInput.trim();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await { "sign-in": signIn, "sign-up": signUp, forgot: sendReset }[view](email);
    } catch {
      setError(CONNECTION_ERROR);
    } finally {
      setBusy(false);
    }
  };

  const waiting = view === "forgot" && cooldown > 0;

  return (
    <>
      <p className="text-sm text-muted mb-6">{COPY[view].intro}</p>

      <form onSubmit={submit} className="space-y-4" aria-busy={busy}>
        <input
          type="email"
          required
          autoFocus
          value={emailInput}
          onChange={(event) => setEmailInput(event.target.value)}
          placeholder="Email"
          name="email"
          autoComplete="email"
          aria-label="Email"
          className={inputClass}
        />
        {view !== "forgot" && (
          <input
            type="password"
            required
            minLength={view === "sign-up" ? MIN_PASSWORD_LENGTH : undefined}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder={view === "sign-up" ? `Password, ${MIN_PASSWORD_LENGTH}+ characters` : "Password"}
            name="password"
            autoComplete={view === "sign-up" ? "new-password" : "current-password"}
            aria-label="Password"
            className={inputClass}
          />
        )}
        <button type="submit" disabled={busy || waiting} className={buttonClass}>
          {waiting ? `Resend in ${cooldown}s` : COPY[view].submit}
        </button>
      </form>

      <Feedback notice={notice} error={error} />

      <div className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-2">
        {view !== "sign-in" && (
          <button type="button" disabled={busy} onClick={() => show("sign-in")} className={linkClass}>Sign in</button>
        )}
        {view !== "sign-up" && (
          <button type="button" disabled={busy} onClick={() => show("sign-up")} className={linkClass}>Create account</button>
        )}
        {view !== "forgot" && (
          <button type="button" disabled={busy} onClick={() => show("forgot")} className={linkClass}>Forgot password?</button>
        )}
      </div>
    </>
  );
}

function NewPasswordForm({ onPasswordSet }: { onPasswordSet: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const invalid = validateNewPassword(password);
    if (invalid) return setError(invalid);
    setError(null);
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) setError(describeError(error));
      else onPasswordSet();
    } catch {
      setError(CONNECTION_ERROR);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <p className="text-sm text-muted mb-6">Choose a new password.</p>
      <form onSubmit={save} className="space-y-4" aria-busy={busy}>
        <input
          type="password"
          required
          autoFocus
          minLength={MIN_PASSWORD_LENGTH}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder={`New password, ${MIN_PASSWORD_LENGTH}+ characters`}
          name="new-password"
          autoComplete="new-password"
          aria-label="New password"
          className={inputClass}
        />
        <button type="submit" disabled={busy} className={buttonClass}>Save password</button>
      </form>
      <Feedback notice={null} error={error} />
    </>
  );
}

function Feedback({ notice, error }: { notice: string | null; error: string | null }) {
  return (
    <>
      {notice && <p role="status" className="mt-4 text-sm text-muted">{notice}</p>}
      {error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
    </>
  );
}
