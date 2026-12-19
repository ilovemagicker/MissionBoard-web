"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { LocaleToggle } from "@/components/locale-toggle";
import { signOutAction } from "@/app/actions/auth";
import { sanitizeNextPath } from "@/lib/deep-links";
import { t, tf } from "@/lib/i18n";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import type { Locale } from "@/lib/types";

export function LoginForm({
  locale,
  next = "/app/missions",
  authError,
}: {
  locale: Locale;
  next?: string;
  authError?: string;
}) {
  const safeNext = sanitizeNextPath(next);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [messageKind, setMessageKind] = useState<"error" | "success">("error");
  const [message, setMessage] = useState<string | null>(
    authError === "auth"
      ? t(locale, "loginFailed")
      : authError === "config"
        ? t(locale, "envMissing")
        : null
  );
  const [busy, setBusy] = useState(false);
  const [loggedInEmail, setLoggedInEmail] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      setLoggedInEmail(data.user?.email ?? null);
    });
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
      setMessageKind("error");
    if (!isSupabaseConfigured()) {
      setMessage(t(locale, "envMissing"));
      return;
    }
    setBusy(true);
    try {
      const supabase = createClient();
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        window.location.href = safeNext;
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: displayName || undefined,
              auth_provider: "email",
            },
          },
        });
        if (error) throw error;
        if (data.session) {
          window.location.href = safeNext;
          return;
        }
        setMessageKind("success");
        setMessage(t(locale, "signupSuccessVerify"));
        setMode("signin");
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : t(locale, "loginFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function onGoogleSignIn() {
    setMessage(null);
      setMessageKind("error");
    if (!isSupabaseConfigured()) {
      setMessage(t(locale, "envMissing"));
      return;
    }
    setBusy(true);
    try {
      const supabase = createClient();
      const redirectTo = new URL(
        "/auth/callback",
        window.location.origin
      );
      redirectTo.searchParams.set("next", safeNext);
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: redirectTo.toString(),
        },
      });
      if (error) throw error;
    } catch (err) {
      setMessage(
        err instanceof Error ? err.message : t(locale, "googleSignInFailed")
      );
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen lg:grid lg:grid-cols-2">
      <aside className="relative hidden flex-col justify-between bg-slate-900 px-10 py-12 text-white lg:flex">
        <div>
          <Link href="/" className="text-sm font-semibold text-brand">
            Onyx Labs
          </Link>
          <h1 className="mt-10 max-w-md text-3xl font-bold tracking-tight">
            {t(locale, "appName")}
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-300">
            {t(locale, "loginSharedBackendHint")}
          </p>
        </div>
        <p className="text-xs text-slate-500">onyxlab.dev</p>
      </aside>

      <div className="flex flex-col justify-center px-6 py-12 sm:px-10">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-6 flex items-center justify-between gap-3 lg:justify-end">
            <Link href="/" className="text-sm font-medium text-brand lg:hidden">
              ← {t(locale, "appName")}
            </Link>
            <LocaleToggle locale={locale} />
          </div>

          <h1 className="text-2xl font-bold text-slate-900">
            {mode === "signin"
              ? t(locale, "loginEmailTitle")
              : t(locale, "signupCreateAccount")}
          </h1>
          <p className="mt-2 text-sm text-slate-500 lg:hidden">
            {t(locale, "loginSharedBackendHint")}
          </p>

          {loggedInEmail && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
              <span className="text-slate-700">
                {tf(locale, "loggedInAs", { email: loggedInEmail })}
              </span>
              <div className="flex gap-2">
                <Link href={safeNext} className="font-semibold text-brand">
                  {t(locale, "goToApp")}
                </Link>
                <form action={signOutAction}>
                  <button type="submit" className="font-semibold text-slate-600">
                    {t(locale, "logout")}
                  </button>
                </form>
              </div>
            </div>
          )}

          {message && (
            <p
              role={messageKind === "success" ? "status" : "alert"}
              className={
                "mt-4 rounded-md border px-3 py-2 text-sm " +
                (messageKind === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-red-200 bg-red-50 text-red-700")
              }
            >
              {message}
            </p>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={onGoogleSignIn}
            className="mt-6 flex h-11 w-full items-center justify-center gap-2 rounded-md border border-slate-200 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            <svg aria-hidden className="h-5 w-5" viewBox="0 0 24 24">
              <path
                fill="#EA4335"
                d="M12 10.2v3.6h5.1c-.2 1.2-.9 2.2-1.9 2.9l3.1 2.4c1.8-1.7 2.8-4.1 2.8-7 0-.7-.1-1.3-.2-1.9H12z"
              />
              <path
                fill="#34A853"
                d="M6.6 14.3l-.8.6-2.7 2.1C4.8 19.7 8.1 22 12 22c2.7 0 5-.9 6.7-2.4l-3.1-2.4c-.9.6-2 .9-3.6.9-2.8 0-5.1-1.9-5.9-4.4z"
              />
              <path
                fill="#4A90E2"
                d="M3.1 7c-.6 1.2-1 2.5-1 4s.4 2.8 1 4l3.5-2.7c-.2-.6-.3-1.2-.3-1.3s.1-.7.3-1.3L3.1 7z"
              />
              <path
                fill="#FBBC05"
                d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.8-2.8C16.9 2.9 14.7 2 12 2 8.1 2 4.8 4.3 3.1 7l3.5 2.7C7 7.8 9.2 5.9 12 5.9z"
              />
            </svg>
            {t(locale, "googleSignIn")}
          </button>

          <div className="relative my-4 text-center text-xs font-medium text-slate-400">
            <span className="relative z-10 bg-[var(--background)] px-2">
              {t(locale, "orDivider")}
            </span>
            <span className="absolute left-0 right-0 top-1/2 h-px -translate-y-1/2 bg-slate-200" />
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-md bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setMode("signin")}
              className={`h-9 rounded text-sm font-semibold ${
                mode === "signin"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500"
              }`}
            >
              {t(locale, "login")}
            </button>
            <button
              type="button"
              onClick={() => setMode("signup")}
              className={`h-9 rounded text-sm font-semibold ${
                mode === "signup"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500"
              }`}
            >
              {t(locale, "signup")}
            </button>
          </div>

          <form onSubmit={onSubmit} className="mt-5 space-y-3">
            {mode === "signup" && (
              <input
                className="h-11 w-full rounded-md border border-slate-200 px-3 text-sm outline-none focus:border-brand focus:ring-1 focus:ring-brand/30"
                placeholder={t(locale, "displayName")}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            )}
            <input
              className="h-11 w-full rounded-md border border-slate-200 px-3 text-sm outline-none focus:border-brand focus:ring-1 focus:ring-brand/30"
              type="email"
              required
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <input
              className="h-11 w-full rounded-md border border-slate-200 px-3 text-sm outline-none focus:border-brand focus:ring-1 focus:ring-brand/30"
              type="password"
              required
              minLength={6}
              placeholder={t(locale, "passwordPlaceholder")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="submit"
              disabled={busy}
              className="flex h-11 w-full items-center justify-center rounded-md bg-brand text-sm font-semibold text-white hover:bg-brand/90 disabled:opacity-50"
            >
              {busy
                ? t(locale, "workingBusy")
                : mode === "signin"
                  ? t(locale, "login")
                  : t(locale, "signupCreateAccount")}
            </button>
          </form>

        </div>
      </div>
    </main>
  );
}
