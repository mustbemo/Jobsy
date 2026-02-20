import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "esbuild";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const rootDir = resolve(__dirname, "..");
const extensionSourceDir = resolve(rootDir, "src/extension");
const extensionDistDir = resolve(rootDir, "dist/extension");
const npxCommand = process.platform === "win32" ? "npx.cmd" : "npx";

rmSync(extensionDistDir, { recursive: true, force: true });
mkdirSync(extensionDistDir, { recursive: true });

await build({
  entryPoints: {
    background: resolve(extensionSourceDir, "background.ts"),
    content: resolve(extensionSourceDir, "content.ts"),
    sidepanel: resolve(extensionSourceDir, "sidepanel.ts"),
  },
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["chrome120"],
  minify: true,
  outdir: extensionDistDir,
});

execFileSync(
  npxCommand,
  [
    "tailwindcss",
    "-i",
    resolve(extensionSourceDir, "content.css"),
    "-o",
    resolve(extensionDistDir, "content.css"),
    "--minify",
  ],
  {
    cwd: rootDir,
    stdio: "inherit",
  },
);

cpSync(
  resolve(extensionSourceDir, "manifest.json"),
  resolve(extensionDistDir, "manifest.json"),
);
cpSync(
  resolve(extensionSourceDir, "popup.html"),
  resolve(extensionDistDir, "popup.html"),
);
cpSync(
  resolve(extensionSourceDir, "sidepanel.html"),
  resolve(extensionDistDir, "sidepanel.html"),
);

console.log(`Chrome extension built in ${extensionDistDir}`);
