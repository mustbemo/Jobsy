import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";

import { SignupForm } from "./signup-form";

export default async function SignupPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session) redirect("/");

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-[#FFF8F0] via-white to-orange-50/40 px-4">
      <div className="w-full max-w-md space-y-6 rounded-2xl border border-orange-100 bg-white p-8 shadow-lg shadow-orange-100/50">
        <div className="space-y-2 text-center">
          <h1 className="text-2xl font-semibold text-stone-900">Create your account</h1>
          <p className="text-sm text-stone-600">
            Sign up with email. You will set up your candidate profile next.
          </p>
        </div>
        <SignupForm />
        <p className="text-center text-sm text-stone-600">
          Already have an account?{" "}
          <Link
            className="font-medium text-orange-700 underline decoration-orange-200"
            href="/login"
          >
            Sign in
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
