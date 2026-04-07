import type { MainaVaultV1 } from "./maina-vault-types";

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deriveAesKey(password: string, username: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const saltBuf = await crypto.subtle.digest(
    "SHA-256",
    enc.encode(`maina:vault:v1:${username.toLowerCase()}`),
  );
  const salt = new Uint8Array(saltBuf);
  const keyMaterial = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, [
    "deriveKey",
  ]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 100_000, hash: "SHA-256" },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encryptVault(
  password: string,
  username: string,
  data: MainaVaultV1,
): Promise<string> {
  const key = await deriveAesKey(password, username);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const enc = new TextEncoder();
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    enc.encode(JSON.stringify(data)),
  );
  const combined = new Uint8Array(iv.length + ct.byteLength);
  combined.set(iv);
  combined.set(new Uint8Array(ct), iv.length);
  return bytesToBase64(combined);
}

export async function decryptVault(
  password: string,
  username: string,
  b64: string,
): Promise<MainaVaultV1> {
  const raw = base64ToBytes(b64);
  if (raw.length < 13) throw new Error("Invalid vault payload");
  const iv = raw.slice(0, 12);
  const ct = raw.slice(12);
  const key = await deriveAesKey(password, username);
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ct);
  const json = new TextDecoder().decode(pt);
  const parsed = JSON.parse(json) as MainaVaultV1;
  if (parsed.v !== 1) throw new Error("Unsupported vault version");
  return parsed;
}
