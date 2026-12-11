"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { Home, Loader2 } from "lucide-react";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export function SignupForm() {
  const { register } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({
    username: "",
    full_name: "",
    email: "",
    phone: "",
    password: "",
    role: "tenant" as "tenant" | "landlord",
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const set = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await register(form);
      router.push("/login?created=1");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create the account");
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
          <h1 className="text-2xl font-bold tracking-tight">Create account</h1>
          <p className="mt-1 text-sm text-stone-500">Your home at a pocket friendly price</p>
        </div>
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}
        <form onSubmit={onSubmit} className="space-y-4">
          <label className="block text-sm font-medium">
            Username
            <input className="field mt-1.5" value={form.username} onChange={(event) => set("username", event.target.value)} required placeholder="Choose a unique username" />
          </label>
          <label className="block text-sm font-medium">
            Full name
            <input className="field mt-1.5" value={form.full_name} onChange={(event) => set("full_name", event.target.value)} required placeholder="Ada Okonkwo" />
          </label>
          <label className="block text-sm font-medium">
            Email
            <input className="field mt-1.5" type="email" value={form.email} onChange={(event) => set("email", event.target.value)} required placeholder="you@example.com" />
          </label>
          <label className="block text-sm font-medium">
            Phone
            <input className="field mt-1.5" value={form.phone} onChange={(event) => set("phone", event.target.value)} required placeholder="+234 800 000 0000" />
          </label>
          <label className="block text-sm font-medium">
            Password
            <input className="field mt-1.5" type="password" minLength={8} value={form.password} onChange={(event) => set("password", event.target.value)} required placeholder="At least 8 characters" />
          </label>
          <label className="block text-sm font-medium">
            I am a
            <select className="field mt-1.5" value={form.role} onChange={(event) => set("role", event.target.value)}>
              <option value="tenant">Tenant — looking for a home</option>
              <option value="landlord">Landlord — listing a property</option>
            </select>
          </label>
          <p className="text-xs text-stone-500">We collect your name, email and phone to run your account. Admin accounts cannot be created here.</p>
          <button className="btn-primary w-full" disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Create account
          </button>
        </form>
        <p className="text-center text-sm text-stone-500">
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-brand-500">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
