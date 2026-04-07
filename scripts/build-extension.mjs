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
  envVars.BETTER_AUTH_URL ?? envVars.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
const apiBaseUrl =
  envVars.NEXT_PUBLIC_MAINA_API_URL ?? envVars.BETTER_AUTH_URL ?? envVars.NEXT_PUBLIC_APP_URL ?? webAppUrl;
const extensionOnboardingPrefill = envVars.MAINA_EXTENSION_ONBOARDING_PREFILL === "1";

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
    "__MAINA_WEB_APP_URL__": JSON.stringify(webAppUrl),
    "__MAINA_API_BASE_URL__": JSON.stringify(apiBaseUrl.replace(/\/$/, "")),
    "__MAINA_ONBOARDING_DEV_PREFILL__": JSON.stringify(extensionOnboardingPrefill),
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

// Copy icons
const iconsSourceDir = resolve(extensionSourceDir, "icons");
const iconsDistDir = resolve(extensionDistDir, "icons");

if (existsSync(iconsSourceDir)) {
  mkdirSync(iconsDistDir, { recursive: true });
  cpSync(iconsSourceDir, iconsDistDir, { recursive: true });
}

console.log(`Maina extension built in ${extensionDistDir}`);
