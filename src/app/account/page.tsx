import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";

import { SignOutButton } from "@/components/sign-out-button";
import { ensureCandidateProfile, getProfile } from "@/lib/candidate-profile";
import { auth } from "@/lib/auth";

export default async function AccountPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  await ensureCandidateProfile(session.user.id);
  const profile = await getProfile(session.user.id);

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#FFF8F0] via-white to-orange-50/40 px-4 py-10">
      <div className="mx-auto max-w-lg space-y-6 rounded-2xl border border-orange-100 bg-white p-8 shadow-lg shadow-orange-100/50">
        <h1 className="text-2xl font-semibold text-stone-900">
          Account
        </h1>
        <div className="space-y-1 text-sm text-stone-700">
          <p>
            <span className="font-medium text-stone-900">
              Name:
            </span>{" "}
            {session.user.name}
          </p>
          <p>
            <span className="font-medium text-stone-900">
              Email:
            </span>{" "}
            {session.user.email}
          </p>
          {profile?.onboardingCompletedAt ? (
            <p className="text-orange-700">
              Onboarding completed
            </p>
          ) : (
            <p>
              <Link className="font-medium text-orange-700 underline decoration-orange-200" href="/onboarding">
                Continue onboarding
              </Link>
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-3">
          <SignOutButton />
          <Link
            href="/"
            className="inline-flex items-center rounded-lg border border-orange-200 px-4 py-2 text-sm font-medium text-stone-800 hover:bg-orange-50"
          >
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}
