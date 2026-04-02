declare const __MAINA_API_KEY__: string;

const BUILD_TIME_KEY: string =
  typeof __MAINA_API_KEY__ !== "undefined" ? __MAINA_API_KEY__ : "";

export function getApiKey(): string {
  return BUILD_TIME_KEY;
}

export function hasApiKey(): boolean {
  return BUILD_TIME_KEY.trim().length > 0;
}
