declare const __MAINA_API_KEY__: string;

/** Optional dev fallback from build; users normally set a key in the side panel. */
export function getBuildTimeApiKeyFallback(): string {
  if (typeof __MAINA_API_KEY__ !== "undefined" && __MAINA_API_KEY__.trim().length > 0) {
    return __MAINA_API_KEY__.trim();
  }
  return "";
}
