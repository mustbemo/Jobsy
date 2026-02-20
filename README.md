# Hello Widget Chrome Extension (Next.js + TypeScript + Tailwind)

This project contains:
- A Next.js app (for local docs/dev UI).
- A Chrome extension content script that injects a widget in the bottom-right of every page.
- A popup page shown when you click the extension icon in Chrome toolbar.

When you click the widget button, it shows: `Hello`.

## Install dependencies

```bash
npm install
```

## Build the extension

```bash
npm run build:extension
```

This creates:
- `dist/extension/manifest.json`
- `dist/extension/content.js`
- `dist/extension/content.css`
- `dist/extension/popup.html`

## Load in Chrome

1. Open `chrome://extensions`
2. Turn on **Developer mode** (top-right)
3. Click **Load unpacked**
4. Select `/Users/mohammeddanish/workspace/extension/dist/extension`
5. Open extension **Details** and set **Site access** to **On all sites**

## Reload after code updates

1. Run `npm run build:extension`
2. Go to `chrome://extensions`
3. Click the **Reload** button on the `Hello Widget` extension card
4. Refresh the webpage you want to test

## Test it

1. Open a normal website in Chrome (example: `https://example.com`).
2. Confirm the smiley widget is fixed at the bottom-right.
3. Click it.
4. You should see a small popup above the smiley with `Hello`.
5. Press `Option+Shift+H` (Mac) or `Alt+Shift+H` (Windows/Linux) to toggle the hello popup on/off.
6. Press the same shortcut again to hide it.
7. Click the extension icon in Chrome top toolbar to open an "About" popup.

Note: content scripts do not run on restricted pages such as `chrome://...`, the Chrome Web Store, and extension pages.

## Useful scripts

- `npm run dev` - run the Next.js app locally.
- `npm run build` - build the Next.js app.
- `npm run build:extension` - build the Chrome extension output.
- `npm run build:all` - build both Next.js app and extension.
