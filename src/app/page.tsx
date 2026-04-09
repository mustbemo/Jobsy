import Image from "next/image";

export default function Home() {
  return (
    <div className="min-h-screen bg-stone-50 px-6 py-12 text-stone-800">
      <main className="mx-auto max-w-xl rounded-xl border border-stone-200 bg-white p-8 shadow-sm">
        <div className="flex items-center gap-3">
          <Image src="/logo.png" alt="Jobsy" width={40} height={40} className="h-10 w-10 rounded-lg" />
          <h1 className="text-xl font-semibold text-stone-900">Jobsy API</h1>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-stone-600">
          This server hosts APIs for the Jobsy Chrome extension (account sync, resume upload, and
          AI features). Install and use the extension from the sidebar on Wellfound — there is no web
          app here.
        </p>
        <p className="mt-4 text-xs text-stone-500">
          Build the extension with <code className="rounded bg-stone-100 px-1">npm run build:extension</code>{" "}
          and load <code className="rounded bg-stone-100 px-1">dist/extension</code> in Chrome.
        </p>
      </main>
    </div>
  );
}
