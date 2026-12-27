"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { safeCallbackUrl } from "@/lib/callbackUrl";
import { api, Button, Input, StatusMessage } from "@/components/admin/ui";

/** The public pages' colours instead of the dashboard's. */
export const submitStyle =
  "w-full !bg-lamp !py-3 !font-semibold !text-night hover:!bg-[#ffd595]";

type Mode = "login" | "signup";

const TABS: { mode: Mode; label: string }[] = [
  { mode: "login", label: "Sign in" },
  { mode: "signup", label: "Create account" },
];

/** Signing in and creating an account, side by side on one page. */
export function AuthForms({
  initialMode,
  callbackUrl: rawCallbackUrl,
}: {
  initialMode: Mode;
  callbackUrl: string | null;
}) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const callbackUrl = safeCallbackUrl(rawCallbackUrl);

  return (
    <div>
      <h1 className="sr-only">
        {TABS.find((tab) => tab.mode === mode)?.label}
      </h1>
      <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-[#f1e6d0] p-1">
        {TABS.map((tab) => (
          <button
            key={tab.mode}
            type="button"
            aria-pressed={mode === tab.mode}
            onClick={() => setMode(tab.mode)}
            className={`rounded-md px-3 py-2 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
              mode === tab.mode
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {mode === "login" ? (
        <LoginForm callbackUrl={callbackUrl} />
      ) : (
        <SignupForm callbackUrl={callbackUrl} />
      )}
    </div>
  );
}

function LoginForm({ callbackUrl }: { callbackUrl: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });
      if (!result || result.error) {
        setError(
          result?.code === "rate_limited"
            ? "Too many attempts. Please wait 15 minutes and try again."
            : "Invalid email or password."
        );
        return;
      }
      router.push(callbackUrl);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="login-1"
          className="mb-1 block text-sm font-medium text-gray-700"
        >
          Email
        </label>
        <Input
          id="login-1"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
        />
      </div>
      <div>
        <label
          htmlFor="login-2"
          className="mb-1 block text-sm font-medium text-gray-700"
        >
          Password
        </label>
        <Input
          id="login-2"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoComplete="current-password"
        />
        <Link
          href="/forgot-password"
          className="mt-2 inline-block text-sm text-gray-600 underline hover:text-gray-900"
        >
          Forgot your password?
        </Link>
      </div>
      {error && <StatusMessage kind="error">{error}</StatusMessage>}
      <Button type="submit" disabled={submitting} className={submitStyle}>
        {submitting ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

function SignupForm({ callbackUrl }: { callbackUrl: string }) {
  const router = useRouter();
  const [organizationName, setOrganizationName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await api.post("/api/auth/signup", { organizationName, email, password });
      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });
      if (!result || result.error) {
        setError("Account created, but sign-in failed. Try signing in.");
        return;
      }
      router.push(callbackUrl);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sign up");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="signup-1"
          className="mb-1 block text-sm font-medium text-gray-700"
        >
          Organization name
        </label>
        <Input
          id="signup-1"
          value={organizationName}
          onChange={(e) => setOrganizationName(e.target.value)}
          placeholder="My Company"
          required
        />
      </div>
      <div>
        <label
          htmlFor="signup-2"
          className="mb-1 block text-sm font-medium text-gray-700"
        >
          Email
        </label>
        <Input
          id="signup-2"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
        />
      </div>
      <div>
        <label
          htmlFor="signup-3"
          className="mb-1 block text-sm font-medium text-gray-700"
        >
          Password
        </label>
        <Input
          id="signup-3"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={8}
          autoComplete="new-password"
        />
        <p className="mt-1 text-xs text-gray-500">At least 8 characters.</p>
      </div>
      {error && <StatusMessage kind="error">{error}</StatusMessage>}
      <Button type="submit" disabled={submitting} className={submitStyle}>
        {submitting ? "Creating account…" : "Create account"}
      </Button>
      <p className="text-center text-xs text-gray-600">
        By creating an account you agree to our{" "}
        <Link href="/terms" className="underline">
          terms
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="underline">
          privacy policy
        </Link>
        .
      </p>
    </form>
  );
}
