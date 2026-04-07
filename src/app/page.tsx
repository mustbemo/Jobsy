import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";

import { ensureCandidateProfile, getProfile } from "@/lib/candidate-profile";
import { auth } from "@/lib/auth";

export default async function Home() {
  const session = await auth.api.getSession({ headers: await headers() });

  if (session) {
    await ensureCandidateProfile(session.user.id);
    const profile = await getProfile(session.user.id);
    if (profile && !profile.onboardingCompletedAt) {
      redirect("/onboarding");
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#FFF8F0] via-white to-orange-50/30 px-6 py-10 text-stone-900">
      <main className="mx-auto max-w-3xl rounded-2xl border border-orange-100 bg-white p-8 shadow-lg shadow-orange-100/40">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <h1 className="text-3xl font-bold text-stone-900">Maina</h1>
          <nav className="flex flex-wrap gap-3 text-sm">
            {session ? (
              <>
                <span className="self-center text-stone-600">
                  {session.user.name}
                </span>
                <Link
                  className="rounded-lg bg-orange-500 px-3 py-2 font-medium text-white shadow-sm shadow-orange-500/30 hover:bg-orange-600"
                  href="/account"
                >
                  Account
                </Link>
              </>
            ) : (
              <>
                <Link
                  className="rounded-lg border border-orange-200 px-3 py-2 font-medium text-stone-800 hover:bg-orange-50"
                  href="/login"
                >
                  Sign in
                </Link>
                <Link
                  className="rounded-lg bg-orange-500 px-3 py-2 font-medium text-white shadow-sm shadow-orange-500/30 hover:bg-orange-600"
                  href="/signup"
                >
                  Sign up
                </Link>
              </>
            )}
          </nav>
        </div>
        <p className="mt-3 text-stone-600">
          Chrome extension for Wellfound job listings, plus this Next.js app for
          your account and candidate profile.
        </p>
        <div className="mt-6 space-y-5">
          <section>
            <h2 className="text-lg font-semibold">Build the extension</h2>
            <code className="mt-2 block rounded-md bg-slate-900 px-4 py-3 text-sm text-slate-100">
              npm run build:extension
            </code>
          </section>
          <section>
            <h2 className="text-lg font-semibold">
              Load it in Chrome (Developer Mode)
            </h2>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-stone-700">
              <li>Open chrome://extensions</li>
              <li>Enable Developer mode</li>
              <li>Click Load unpacked</li>
              <li>Select the dist/extension folder</li>
              <li>In Details, set Site access to On all sites</li>
            </ol>
          </section>
          <section>
            <h2 className="text-lg font-semibold">Database</h2>
            <p className="mt-2 text-stone-700">
              Set <code className="rounded bg-orange-50 px-1 text-stone-800">DATABASE_URL</code> and run{" "}
              <code className="rounded bg-orange-50 px-1 text-stone-800">npm run db:migrate</code>{" "}
              (or <code className="rounded bg-orange-50 px-1 text-stone-800">db:push</code> for dev).
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
