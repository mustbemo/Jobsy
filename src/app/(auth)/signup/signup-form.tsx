"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { authClient } from "@/lib/auth-client";

export function SignupForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setPending(true);
    try {
      const { error: err } = await authClient.signUp.email({
        email: email.trim(),
        password,
        name: name.trim() || email.trim().split("@")[0] || "User",
        callbackURL: "/",
      });
      if (err) {
        setError(err.message || "Could not create account.");
        return;
      }
      router.refresh();
      router.push("/");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={(e) => void handleSubmit(e)}>
      <label className="block text-sm font-medium text-stone-700">
        Name
        <input
          type="text"
          name="name"
          autoComplete="name"
          required
          className="mt-1 w-full rounded-lg border border-orange-100 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm outline-none ring-orange-200/40 focus:border-orange-400 focus:ring-2"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name"
        />
      </label>
      <label className="block text-sm font-medium text-stone-700">
        Email
        <input
          type="email"
          name="email"
          autoComplete="email"
          required
          className="mt-1 w-full rounded-lg border border-orange-100 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm outline-none ring-orange-200/40 focus:border-orange-400 focus:ring-2"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      <label className="block text-sm font-medium text-stone-700">
        Password
        <input
          type="password"
          name="password"
          autoComplete="new-password"
          required
          minLength={8}
          className="mt-1 w-full rounded-lg border border-orange-100 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm outline-none ring-orange-200/40 focus:border-orange-400 focus:ring-2"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      <label className="block text-sm font-medium text-stone-700">
        Confirm password
        <input
          type="password"
          name="confirm"
          autoComplete="new-password"
          required
          className="mt-1 w-full rounded-lg border border-orange-100 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm outline-none ring-orange-200/40 focus:border-orange-400 focus:ring-2"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
      </label>
      {error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-orange-500/30 hover:bg-orange-600 disabled:opacity-60"
      >
        {pending ? "Creating account…" : "Create account"}
      </button>
    </form>
  );
}
