/** Packaged as `logo.png` next to the extension bundle (see `scripts/build-extension.mjs`). */
export function BrandLogoImg(props: { className?: string; alt?: string }) {
  const src =
    typeof chrome !== "undefined" &&
    typeof chrome.runtime !== "undefined" &&
    typeof chrome.runtime.getURL === "function"
      ? chrome.runtime.getURL("logo.png")
      : "/logo.png";
  return (
    <img
      src={src}
      alt={props.alt ?? ""}
      className={props.className}
      loading="lazy"
      decoding="async"
    />
  );
}
