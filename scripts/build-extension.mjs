import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "esbuild";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const rootDir = resolve(__dirname, "..");
const extensionSourceDir = resolve(rootDir, "src/extension");
const extensionDistDir = resolve(rootDir, "dist/extension");
const npxCommand = process.platform === "win32" ? "npx.cmd" : "npx";

// Parse .env to inject OPENROUTER_API_KEY at build time
function loadEnv() {
  const envPath = resolve(rootDir, ".env");
  if (!existsSync(envPath)) return {};
  const vars = {};
  for (const line of readFileSync(envPath, "utf-8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    vars[trimmed.slice(0, eqIdx).trim()] = trimmed.slice(eqIdx + 1).trim();
  }
  return vars;
}

const envVars = loadEnv();
const apiKey = envVars.OPENROUTER_API_KEY ?? "";
if (!apiKey) console.warn("WARNING: OPENROUTER_API_KEY not in .env (optional; users can add a key in the panel)");
const webAppUrl =
  envVars.NEXT_PUBLIC_JOBSY_API_URL ??
  envVars.JOBSY_API_PUBLIC_URL ??
  envVars.NEXT_PUBLIC_MAINA_API_URL ??
  envVars.MAINA_API_PUBLIC_URL ??
  envVars.NEXT_PUBLIC_APP_URL ??
  "";
if (!webAppUrl) {
  console.warn(
    "WARNING: No app URL found in .env. Set NEXT_PUBLIC_APP_URL (or JOBSY_API_PUBLIC_URL / NEXT_PUBLIC_JOBSY_API_URL).",
  );
}
const apiBaseUrl =
  envVars.NEXT_PUBLIC_JOBSY_API_URL ??
  envVars.JOBSY_API_PUBLIC_URL ??
  envVars.NEXT_PUBLIC_MAINA_API_URL ??
  envVars.MAINA_API_PUBLIC_URL ??
  webAppUrl;
const extensionOnboardingPrefill = envVars.MAINA_EXTENSION_ONBOARDING_PREFILL === "1";
/** Optional dev-only: set MAINA_DEV_OPENROUTER_KEY in .env to pre-fill the register form (never commit real keys). */
const devOpenRouterDefault = envVars.MAINA_DEV_OPENROUTER_KEY ?? "";

rmSync(extensionDistDir, { recursive: true, force: true });
mkdirSync(extensionDistDir, { recursive: true });

// Bundle TypeScript / TSX entry points
await build({
  entryPoints: {
    background: resolve(extensionSourceDir, "background.ts"),
    content: resolve(extensionSourceDir, "content-entry.tsx"),
    popup: resolve(extensionSourceDir, "popup.tsx"),
  },
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["chrome120"],
  minify: true,
  outdir: extensionDistDir,
  jsx: "automatic",
  jsxImportSource: "react",
  loader: { ".mdx": "text", ".css": "text" },
  define: {
    "process.env.NODE_ENV": '"production"',
    "__MAINA_API_KEY__": JSON.stringify(apiKey),
    "__JOBSY_WEB_APP_URL__": JSON.stringify(webAppUrl),
    "__JOBSY_API_BASE_URL__": JSON.stringify(apiBaseUrl.replace(/\/$/, "")),
    "__MAINA_ONBOARDING_DEV_PREFILL__": JSON.stringify(extensionOnboardingPrefill),
    "__MAINA_DEV_OPENROUTER_DEFAULT__": JSON.stringify(devOpenRouterDefault),
  },
});

// Build CSS files through Tailwind CLI
const cssFiles = ["popup.css"];

for (const cssFile of cssFiles) {
  const inputPath = resolve(extensionSourceDir, cssFile);
  const outputPath = resolve(extensionDistDir, cssFile);

  if (existsSync(inputPath)) {
    cpSync(inputPath, outputPath);
  }
}

// Content script CSS (through Tailwind)
const contentCssInput = resolve(extensionSourceDir, "content.css");
if (existsSync(contentCssInput)) {
  execFileSync(
    npxCommand,
    [
      "tailwindcss",
      "-i",
      contentCssInput,
      "-o",
      resolve(extensionDistDir, "content.css"),
      "--minify",
    ],
    {
      cwd: rootDir,
      stdio: "inherit",
    },
  );
}

// Copy static files
cpSync(
  resolve(extensionSourceDir, "manifest.json"),
  resolve(extensionDistDir, "manifest.json"),
);
cpSync(
  resolve(extensionSourceDir, "popup.html"),
  resolve(extensionDistDir, "popup.html"),
);

/**
 * chrome://extensions/ and the toolbar use manifest `icons` (16 / 48 / 128).
 * Those used to be hand-copied PNGs under src/extension/icons and could stay
 * on an old design while public/logo.png changed — generate from logo.png so
 * there is one source of truth. Falls back to src/extension/icons if logo.png
 * is missing.
 */
const iconsSourceDir = resolve(extensionSourceDir, "icons");
const iconsDistDir = resolve(extensionDistDir, "icons");
const logoSourceForIcons = resolve(rootDir, "public/logo.png");

if (existsSync(logoSourceForIcons)) {
  mkdirSync(iconsDistDir, { recursive: true });
  const sharp = (await import("sharp")).default;
  for (const size of [16, 48, 128]) {
    await sharp(logoSourceForIcons)
      .resize(size, size, {
        fit: "contain",
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .png()
      .toFile(resolve(iconsDistDir, `icon-${size}.png`));
  }
} else if (existsSync(iconsSourceDir)) {
  mkdirSync(iconsDistDir, { recursive: true });
  cpSync(iconsSourceDir, iconsDistDir, { recursive: true });
} else {
  console.warn("WARNING: public/logo.png and src/extension/icons missing — extension icons omitted.");
}

const logoSource = resolve(rootDir, "public/logo.png");
const logoDest = resolve(extensionDistDir, "logo.png");
if (existsSync(logoSource)) {
  cpSync(logoSource, logoDest);
} else {
  console.warn("WARNING: public/logo.png missing — extension UI logo will not load.");
}

console.log(`Jobsy extension built in ${extensionDistDir}`);
