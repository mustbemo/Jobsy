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
if (!apiKey) console.warn("WARNING: OPENROUTER_API_KEY not found in .env");

rmSync(extensionDistDir, { recursive: true, force: true });
mkdirSync(extensionDistDir, { recursive: true });

// Bundle TypeScript / TSX entry points
await build({
  entryPoints: {
    background: resolve(extensionSourceDir, "background.ts"),
    content: resolve(extensionSourceDir, "content.ts"),
    sidepanel: resolve(extensionSourceDir, "sidepanel.tsx"),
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
  loader: { ".mdx": "text" },
  define: {
    "process.env.NODE_ENV": '"production"',
    "__MAINA_API_KEY__": JSON.stringify(apiKey),
  },
});

// Build CSS files through Tailwind CLI
const cssFiles = ["sidepanel.css", "popup.css"];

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
  resolve(extensionSourceDir, "sidepanel.html"),
  resolve(extensionDistDir, "sidepanel.html"),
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
