/**
 * MV3: after an extension reload, old content scripts / panel JS may still run briefly.
 * `chrome.runtime.sendMessage`, `connect`, etc. then throw or reject with
 * "Extension context invalidated."
 */

export function isExtensionContextValid(): boolean {
  try {
    return Boolean(chrome.runtime?.id);
  } catch {
    return false;
  }
}

/** Map internal Chrome errors to copy users can act on. */
export function mapExtensionRuntimeError(message: string): string {
  if (message.includes("Extension context invalidated")) {
    return "Extension was reloaded. Refresh this page to continue using Jobsy.";
  }
  return message;
}

export function mapExtensionRuntimeUnknown(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  return mapExtensionRuntimeError(msg);
}
