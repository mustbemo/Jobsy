/** Restrict server-side fetches to UploadThing CDNs to reduce SSRF risk. */
export function isAllowedUploadThingFileUrl(urlString: string): boolean {
  let url: URL;
  try {
    url = new URL(urlString);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  const h = url.hostname.toLowerCase();
  return (
    h === "utfs.io" ||
    h === "ufs.sh" ||
    h.endsWith(".ufs.sh") ||
    h.endsWith(".uploadthing.com") ||
    h === "uploadthing.com" ||
    h.endsWith(".utfs.io")
  );
}
