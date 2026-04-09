# Jobsy

**Jobsy** is a Chrome extension (Manifest V3) that helps you work through **Wellfound** job listings with AI: understand the role, check fit against your resume, draft application answers, and ask questions about the posting. It runs **only on [wellfound.com](https://wellfound.com)** and opens as an **in-page sidebar** next to the job content.

---

## What it does

### Job context header

When a **specific job post** is detected, the header shows the **role title** and **company** (scraped from the page, including job drawer and job detail layouts). If you are on Wellfound but **not** on a single listing (for example `/jobs` or a company page without a focused job), the header shows a **red error state** explaining that you need to open an actual job post.

### Copilot tabs

| Tab | Purpose |
|-----|--------|
| **Insight** | Plain-language summary of the role: expectations, stack, and what the employer is looking for. |
| **Apply** | Reads fields from the open apply form (modal or slide-in drawer), drafts answers from your **bundled resume** via the AI, then lets you **Fill form** to write answers into the page (text inputs, textareas, selects, and Yes/No-style radios). |
| **Match** | Structured fit analysis: score and sections grounded in the job description and your resume. |
| **Ask** | Chat-style Q&A about the job and your background (not a substitute for submitting the employer’s form). |

### Apply flow details

- On URLs like `wellfound.com/jobs?job_listing_slug=…`, the extension **does not** click “Apply” to open another layer—the apply UI is assumed to already be in the drawer.
- Choice questions (e.g. Yes/No) are sent to the model with **clear options**; the UI shows **question text only**, without synthetic “choose one” suffixes in the draft list.
- While answers are generating, the panel shows a **loading state** instead of streaming raw JSON; when the response is ready, answers appear in a readable list.

### Floating control

A small **Jobsy** FAB on Wellfound toggles the sidebar. The extension can **inset** the page so content is not hidden behind the panel (with responsive behavior on narrow viewports).

### Keyboard shortcut

- **Alt+Shift+M** (Mac and Windows/Linux): toggle the Jobsy sidebar (`chrome.commands` in the manifest).

### Toolbar popup

Clicking the extension icon opens a **settings-style popup**: API key status (from build), **Test connection** to OpenRouter, and the toggle shortcut reminder.

---

## Architecture (high level)

```
src/extension/
├── manifest.json          # MV3: content script on wellfound.com only
├── background.ts          # Forwards messages to the active tab (job data, apply extract/fill)
├── content-entry.tsx      # Injects sidebar host + FAB, bridges page ↔ extension UI
├── popup.tsx / popup.html # Toolbar popup (API check)
├── panel/                 # React UI: tabs, job bar, copilots
├── lib/
│   ├── extractor.ts       # Job + apply-form field detection, fill helpers
│   ├── prompts.ts       # System/user prompts for each copilot
│   ├── openrouter.ts    # Chat Completions API, streaming, retries
│   ├── storage.ts       # Build-time API key
│   ├── resume.ts        # Resume text from bundled MDX
│   └── …
├── data/resume.mdx      # Your resume source for AI prompts (edit and rebuild)
└── sidepanel.css        # Tailwind entry → content.css for injected UI
```

- **Build** uses **esbuild** for `background`, `content`, and `popup` bundles; **Tailwind CLI** compiles `sidepanel.css` → `content.css`.
- The **panel** is the same React tree used inside a **Shadow DOM** host on the page so styles stay isolated from Wellfound’s CSS.

---

## AI provider and model

- **API:** [OpenRouter](https://openrouter.ai/) (`/api/v1/chat/completions`).
- **Default model:** `anthropic/claude-sonnet-4` (see `src/extension/lib/openrouter.ts`).
- Calls are made **from the extension context** (panel / background flow) using your API key.

---

## Configuration

### OpenRouter API key

1. Create a `.env` file at the **repository root** (not committed):

   ```bash
   OPENROUTER_API_KEY=sk-or-...
   ```

2. Run **`npm run build:extension`**. The build script reads `.env` and **inlines** the key into the bundle as `__MAINA_API_KEY__` (see `scripts/build-extension.mjs` and `src/extension/lib/storage.ts`).

3. If the key is missing, the build prints a warning and copilots that need the API will fail until you rebuild with a key.

**Security note:** The key is embedded in shipped extension files anyone with the unpacked folder can read. For a public distribution you would want a different auth model (e.g. user sign-in and server-side proxy). For personal or team builds, keep the unpacked build private.

### Resume

Edit **`src/extension/data/resume.mdx`**. It is imported as raw text and passed into prompts. **Rebuild the extension** after changes.

---

## Prerequisites

- **Node.js** (LTS recommended)
- **npm**
- **Chrome** (or Chromium) for loading the unpacked extension

---

## Run locally (quick start)

Use this when you want to run the extension on your machine.

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Create `.env` in the repo root**

   Minimum for extension features:

   ```bash
   OPENROUTER_API_KEY=sk-or-...
   ```

   Also needed if you run the Next.js app locally:

   ```bash
   DATABASE_URL=postgres://USER:PASSWORD@HOST:5432/DB_NAME
   UPLOADTHING_TOKEN=YOUR_UPLOADTHING_TOKEN
   # Optional (defaults to http://localhost:3000)
   OPENROUTER_HTTP_REFERER=http://localhost:3000
   ```

3. **Build the extension**

   ```bash
   npm run build:extension
   ```

4. **Load it in Chrome**

   - Open `chrome://extensions`
   - Enable **Developer mode**
   - Click **Load unpacked**
   - Select `dist/extension`

5. **Use it on Wellfound**

   - Open any `wellfound.com` job listing page
   - Toggle the sidebar with **Alt+Shift+M**

6. **After code changes**

   ```bash
   npm run build:extension
   ```

   Then click **Reload** on the extension card in `chrome://extensions`, and refresh your Wellfound tab.

Optional: run the web app:

```bash
npm run dev
```

---

## Scripts

| Command | Description |
|---------|-------------|
| `npm install` | Install dependencies |
| `npm run build:extension` | Build the Chrome extension to `dist/extension/` |
| `npm run dev` | Run the Next.js app (optional; separate from the extension) |
| `npm run build` | Production build of the Next.js app |
| `npm run build:all` | Next.js build + extension build |
| `npm run lint` | ESLint |

---

## Build and load the extension

1. **Build**

   ```bash
   npm install
   npm run build:extension
   ```

2. **Load in Chrome**

   - Open `chrome://extensions`
   - Enable **Developer mode**
   - **Load unpacked** → select the **`dist/extension`** directory inside this repo (e.g. `…/maina/dist/extension`)

3. **After code changes**

   ```bash
   npm run build:extension
   ```

   Then hit **Reload** on the extension card in `chrome://extensions`, and refresh any open Wellfound tabs.

**Output layout** (typical):

- `dist/extension/manifest.json`
- `dist/extension/content.js` / `content.css`
- `dist/extension/background.js`
- `dist/extension/popup.js` / `popup.html` / `popup.css`
- `dist/extension/icons/`

---

## Permissions

Defined in `manifest.json`:

- **`storage`** – reserved for extension preferences where used
- **`tabs`**, **`activeTab`** – resolve the active tab when the panel asks the background script to message the content script
- **`host_permissions`: `https://wellfound.com/*`** – content script and page access only on Wellfound

The extension does **not** request all-sites access by default.

---

## Limitations and caveats

- **Wellfound-only:** UI and scripts run on `wellfound.com` matches only.
- **Job detection** follows rules in `extractor.ts` (`isWellfoundJobPage`, listing slugs, job URLs). If the site changes structure, extraction may need updates.
- **Apply autofill** depends on the same field ordering as extraction; complex widgets (e.g. some React Select flows) may not fill automatically.
- **Disabled or gated fields** (e.g. until profile/location is fixed) may still block submission even when values are inserted.

---

## Tech stack

- **TypeScript**, **React 19**
- **esbuild** (extension bundles)
- **Tailwind CSS v4** (panel styles compiled into `content.css`)
- **marked** (markdown rendering in the panel)
- **Next.js** (present in the repo for optional web usage; the primary product described here is the extension)

---

## Repository layout (abbreviated)

```
maina/
├── README.md                 # This file
├── package.json
├── scripts/build-extension.mjs
├── src/
│   ├── extension/            # Chrome extension source
│   └── app/                  # Next.js app (optional)
└── dist/extension/           # Generated extension (after build; gitignored)
```

---

## Contributing / development tips

- Prefer **small, focused changes** when adjusting extraction or prompts; the DOM varies between job drawer and full job pages.
- After editing **`resume.mdx`**, **`openrouter.ts`** (model), or **prompts**, run **`npm run build:extension`** and reload the extension.
- Use the toolbar popup **Test connection** to verify OpenRouter credentials after a new build.

---

## License / name

**Jobsy** — version and branding as in `manifest.json` (`0.1.0`). Add a `LICENSE` file if you publish the project publicly.
