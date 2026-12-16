"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type PasswordFlow = "reset" | "setup";

const copy = {
  reset: {
    waiting: "Waiting for recovery session...",
    missingSession:
      "Auth session missing. Please open the newest password reset email and use that link directly.",
    notReady:
      "Please open the reset page from the newest password recovery email.",
    success: "Password updated. You can now return to login.",
    button: "Update Password",
  },
  setup: {
    waiting: "Opening your portal setup link...",
    missingSession:
      "This portal setup link has expired or was already used. Please ask Kate for a fresh setup link, or use Forgot Password from the login page.",
    notReady: "Please open this page from your newest portal setup email.",
    success: "Password created. You can now return to login.",
    button: "Create Password",
  },
} as const;

type ResetPasswordFormProps = {
  mode?: PasswordFlow;
  preview?: boolean;
};

export function ResetPasswordForm({ mode = "reset", preview = false }: ResetPasswordFormProps) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [status, setStatus] = useState<
    "loading" | "ready" | "submitting" | "success" | "error"
  >(preview ? "ready" : "loading");
  const [message, setMessage] = useState("");
  const sessionReady = useRef(preview);
  const submissionStatus = useRef<"idle" | "submitting" | "success">("idle");
  const text = copy[mode];

  useEffect(() => {
    if (preview) return;
    const supabase = createSupabaseBrowserClient();

    let mounted = true;

    function syncSession(hasSession: boolean) {
      if (!mounted) return;
      sessionReady.current = hasSession;
      // Auth events also fire during password updates. They must not reopen
      // the form while saving or erase the completed confirmation.
      if (submissionStatus.current !== "idle") return;

      if (hasSession) {
        setStatus("ready");
        setMessage("");
        return;
      }

      setStatus("error");
      setMessage(text.missingSession);
    }

    supabase.auth.getSession().then(({ data }) => {
      syncSession(Boolean(data.session));
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;

      if (session) syncSession(true);
      else if (event === "SIGNED_OUT") syncSession(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [preview, text.missingSession]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (preview) return;
    if (submissionStatus.current !== "idle") return;

    if (!sessionReady.current) {
      setStatus("error");
      setMessage(text.notReady);
      return;
    }

    if (!password || !confirmPassword) {
      setStatus("error");
      setMessage("Please enter and confirm your new password.");
      return;
    }

    if (password !== confirmPassword) {
      setStatus("error");
      setMessage("Passwords do not match.");
      return;
    }

    submissionStatus.current = "submitting";
    setStatus("submitting");
    setMessage("");

    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.auth.updateUser({ password });

    if (error) {
      submissionStatus.current = "idle";
      setStatus("error");
      setMessage(error.message);
      return;
    }

    submissionStatus.current = "success";
    setStatus("success");
    setMessage(text.success);
    setPassword("");
    setConfirmPassword("");
  }

  return (
    <div className="rounded-[24px] bg-[var(--color-cream)] p-6">
      {preview && <p role="note" className="rounded-[18px] border border-[var(--color-line)] bg-[var(--color-cream)] px-4 py-3 text-[0.95rem] text-[var(--color-text)]">Review only. These fields show the student password screen. Saving is disabled and no account is changed.</p>}
      {status === "loading" ? (
        <p className="rounded-[18px] border border-[var(--color-line)] bg-[var(--color-cream)] px-4 py-3 text-[0.95rem] text-[var(--color-text)]">
          {text.waiting}
        </p>
      ) : null}

      {status === "success" ? (
        <div className="rounded-[18px] border border-[rgba(124,163,130,0.22)] bg-[rgba(168,178,159,0.22)] px-5 py-5 text-center text-[0.95rem] text-[var(--color-text)]">
          <p>{message}</p>
          <div className="mt-5">
            <Link href="/login" className="button-pill">
              Go to Portal Login
            </Link>
          </div>
        </div>
      ) : null}

      {status === "error" ? (
        <p className="rounded-[18px] border border-[rgba(160,95,88,0.18)] bg-[var(--color-blush)] px-4 py-3 text-[0.95rem] text-[var(--color-text)]">
          {message}
        </p>
      ) : null}

      {status !== "success" ? (
        <form onSubmit={handleSubmit} className="mt-6 grid gap-4">
          <label className="grid gap-2">
            <span className="text-[0.92rem] font-medium text-[var(--color-text)]">
              New Password
            </span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              className="rounded-[16px] border border-[var(--color-forest)] bg-[var(--color-cream)] px-4 py-3 text-[1rem] text-[var(--color-text)]"
            />
          </label>

          <label className="grid gap-2">
            <span className="text-[0.92rem] font-medium text-[var(--color-text)]">
              Confirm Password
            </span>
            <input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
              className="rounded-[16px] border border-[var(--color-forest)] bg-[var(--color-cream)] px-4 py-3 text-[1rem] text-[var(--color-text)]"
            />
          </label>

          <button
            type="submit"
            disabled={preview || status === "submitting" || status === "loading"}
            className="button-pill disabled:opacity-70"
          >
            {status === "submitting" ? "Saving..." : text.button}
          </button>
        </form>
      ) : null}
    </div>
  );
}
