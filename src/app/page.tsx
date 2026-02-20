export default function Home() {
  return (
    <div className="min-h-screen bg-slate-100 px-6 py-10 text-slate-900">
      <main className="mx-auto max-w-3xl rounded-2xl bg-white p-8 shadow-sm ring-1 ring-slate-200">
        <h1 className="text-3xl font-bold">Hello Widget Extension</h1>
        <p className="mt-3 text-slate-600">
          This project includes a Chrome extension built with Next.js +
          TypeScript + Tailwind.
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
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-slate-700">
              <li>Open chrome://extensions</li>
              <li>Enable Developer mode</li>
              <li>Click Load unpacked</li>
              <li>Select the dist/extension folder</li>
              <li>In Details, set Site access to On all sites</li>
            </ol>
          </section>
          <section>
            <h2 className="text-lg font-semibold">Test</h2>
            <p className="mt-2 text-slate-700">
              Open a normal webpage (not chrome:// pages). You should see a
              fixed smiley widget at bottom-right. Click it and the extension
              side panel opens with Hello plus your current site.
            </p>
            <p className="mt-2 text-slate-700">
              In the side panel, click the Click Learn More button to trigger
              the Learn more link on example.com.
            </p>
            <p className="mt-2 text-slate-700">
              When the side panel is open, the smiley changes to a Close
              button. Click it to close the side panel.
            </p>
            <p className="mt-2 text-slate-700">
              Press Option+Shift+H (Mac) or Alt+Shift+H (Windows/Linux) to
              toggle the side panel open and closed.
            </p>
            <p className="mt-2 text-slate-700">
              Click the extension icon in Chrome toolbar to open the about
              popup.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}
