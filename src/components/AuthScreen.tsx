import { useEffect, useState } from "react";
import { pinToPassword, validateNewPin } from "../lib/pin";
import { ownerEmail, supabase } from "../lib/supabase";

const inputClass =
  "w-full bg-transparent border-b border-rule-strong outline-none py-2.5 text-[17px] placeholder:text-faint focus-visible:outline-none focus-visible:bg-ink/[0.03] transition-colors";
const buttonClass =
  "w-full py-3.5 bg-ink text-bg rounded-md font-mono text-[14px] uppercase hover:opacity-80 active:scale-[0.99] transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 focus-visible:ring-offset-2 focus-visible:ring-offset-bg";
const linkClass =
  "text-sm text-muted underline underline-offset-4 hover:text-ink disabled:opacity-50 disabled:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/15 rounded-sm";

// Supabase allows one recovery email per address per minute by default.
const RESEND_COOLDOWN_SECONDS = 60;

type Props =
  | { mode?: "unlock"; initialError?: string | null }
  | { mode: "set-pin"; onPinSet: () => void };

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

        {!ownerEmail ? (
          <p role="alert" className="text-sm text-red-700">
            Set VITE_OWNER_EMAIL to the existing Supabase account email.
          </p>
        ) : props.mode === "set-pin" ? (
          <SetPinForm onPinSet={props.onPinSet} />
        ) : (
          <UnlockForm initialError={props.initialError ?? null} />
        )}

        {props.mode !== "set-pin" && (
          <div className="mt-6 border-t border-rule pt-5 text-center">
            <p className="mb-3 text-sm text-muted">New here? Try Weekly without an account.</p>
            <a href="/demo" className={`block ${buttonClass} border border-rule-strong !bg-transparent !text-ink`}>
              Try the demo
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

function UnlockForm({ initialError }: { initialError: string | null }) {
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

  const unlock = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!password || busy) return;

    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: ownerEmail,
        password: pinToPassword(password),
      });
      if (error) {
        setError(
          /invalid login credentials/i.test(error.message)
            ? "Incorrect PIN code."
            : error.message,
        );
      }
    } catch {
      setError("Could not connect. Please try again.");
    } finally {
      setPassword("");
      setBusy(false);
    }
  };

  const sendResetLink = async () => {
    if (busy || cooldown > 0) return;

    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(ownerEmail, {
        redirectTo: window.location.origin,
      });
      if (error) {
        setError(error.message);
      } else {
        setNotice("Check your email for a link to set a new PIN.");
        setCooldown(RESEND_COOLDOWN_SECONDS);
      }
    } catch {
      setError("Could not connect. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <p className="text-sm text-muted mb-6">
        Enter your PIN code to unlock this device.
      </p>

      <form onSubmit={unlock} className="space-y-4" aria-busy={busy}>
        <input
          type="password"
          required
          autoFocus
          inputMode="numeric"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="PIN code"
          name="password"
          autoComplete="current-password"
          aria-label="PIN code"
          className={inputClass}
        />
        <button type="submit" disabled={busy} className={buttonClass}>
          Unlock
        </button>
      </form>

      <div className="mt-4 text-center">
        <button
          type="button"
          onClick={sendResetLink}
          disabled={busy || cooldown > 0}
          className={linkClass}
        >
          {cooldown > 0 ? `Forgot PIN? Resend in ${cooldown}s` : "Forgot PIN?"}
        </button>
      </div>

      {notice && (
        <p role="status" className="mt-4 text-sm text-muted">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {error}
        </p>
      )}
    </>
  );
}

function SetPinForm({ onPinSet }: { onPinSet: () => void }) {
  const [pin, setPin] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;

    const invalid = validateNewPin(pin, confirmation);
    if (invalid) {
      setError(invalid);
      return;
    }

    setError(null);
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: pinToPassword(pin),
      });
      if (error) {
        setError(error.message);
      } else {
        onPinSet();
      }
    } catch {
      setError("Could not connect. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const digitsOnly = (value: string) => value.replace(/\D/g, "").slice(0, 4);

  return (
    <>
      <p className="text-sm text-muted mb-6">Choose a new 4-digit PIN.</p>

      <form onSubmit={save} className="space-y-4" aria-busy={busy}>
        <input
          type="password"
          required
          autoFocus
          inputMode="numeric"
          pattern="[0-9]{4}"
          maxLength={4}
          value={pin}
          onChange={(event) => setPin(digitsOnly(event.target.value))}
          placeholder="New PIN"
          name="new-password"
          autoComplete="new-password"
          aria-label="New PIN"
          className={inputClass}
        />
        <input
          type="password"
          required
          inputMode="numeric"
          pattern="[0-9]{4}"
          maxLength={4}
          value={confirmation}
          onChange={(event) => setConfirmation(digitsOnly(event.target.value))}
          placeholder="Repeat new PIN"
          name="confirm-password"
          autoComplete="new-password"
          aria-label="Repeat new PIN"
          className={inputClass}
        />
        <button type="submit" disabled={busy} className={buttonClass}>
          Save PIN
        </button>
      </form>

      {error && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {error}
        </p>
      )}
    </>
  );
}
