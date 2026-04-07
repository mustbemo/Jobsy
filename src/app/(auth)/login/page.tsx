import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";

import { LoginForm } from "./login-form";

export default async function LoginPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session) redirect("/");

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-[#FFF8F0] via-white to-orange-50/40 px-4">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-orange-100 bg-white p-8 shadow-lg shadow-orange-100/50">
        <div className="space-y-2 text-center">
          <h1 className="text-2xl font-semibold text-stone-900">Sign in</h1>
          <p className="text-sm text-stone-600">Use your email and password to access Maina.</p>
        </div>
        <LoginForm />
        <p className="text-center text-sm text-stone-600">
          No account yet?{" "}
          <Link
            className="font-medium text-orange-700 underline decoration-orange-200"
            href="/signup"
          >
            Sign up
          </Link>
        </p>
        <p className="text-center text-xs text-stone-500">
          <Link href="/" className="underline">
            Back to home
          </Link>
        </p>
      </div>
    </div>
  );
}
