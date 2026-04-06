export function SectionLoading({ label }: { label: string }) {
  return (
    <div className="maina-section-loading" role="status" aria-live="polite">
      <div className="maina-section-loading-dots" aria-hidden>
        <span className="maina-section-loading-dot" />
        <span className="maina-section-loading-dot" />
        <span className="maina-section-loading-dot" />
      </div>
      <p className="maina-section-loading-label">{label}</p>
    </div>
  );
}
