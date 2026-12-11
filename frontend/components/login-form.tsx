"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { Home, Loader2 } from "lucide-react";
import { ApiError } from "@/lib/api";
import { dashboardPath, useAuth } from "@/lib/auth";

export function LoginForm() {
  const { login, user } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!user) return;
    const next = params.get("next");
    const safe = next && next.startsWith("/") && !next.startsWith("//") ? next : dashboardPath(user.role);
    router.replace(safe);
  }, [user, params, router]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(username, password);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Invalid username or password");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-stone-100 p-4">
      <div className="card w-full max-w-md space-y-6 p-6 shadow-lg sm:p-8">
        <div className="text-center">
          <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-500 text-white">
            <Home className="h-6 w-6" />
          </span>
          <h1 className="text-2xl font-bold tracking-tight">Welcome back</h1>
          <p className="mt-1 text-sm text-stone-500">Sign in to your HouseHunt NG account</p>
        </div>
        {params.get("created") && (
          <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">Account created. You can sign in now.</p>
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}
        <form onSubmit={onSubmit} className="space-y-4">
          <label className="block text-sm font-medium">
            Username
            <input className="field mt-1.5" value={username} onChange={(event) => setUsername(event.target.value)} required autoComplete="username" />
          </label>
          <label className="block text-sm font-medium">
            Password
            <input className="field mt-1.5" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required autoComplete="current-password" />
          </label>
          <button className="btn-primary w-full" disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Sign in
          </button>
        </form>
        <details className="rounded-xl bg-stone-50 p-3 text-sm text-stone-600">
          <summary className="cursor-pointer font-medium">Local demo accounts</summary>
          <p className="mt-2">admin / HousehuntAdmin1</p>
          <p>ada / LandlordPass1</p>
          <p>tunde / TenantPass1</p>
        </details>
        <p className="text-center text-sm text-stone-500">
          Don&apos;t have an account?{" "}
          <Link href="/signup" className="font-medium text-brand-500">
            Sign up
          </Link>
        </p>
      </div>
    </div>
  );
}
