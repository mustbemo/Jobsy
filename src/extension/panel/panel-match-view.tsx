import { useId, useState } from "react";
import type { MatchAnalysis, MatchBullet } from "../lib/types";

function scoreTier(n: number): { label: string; className: string } {
  if (n >= 85) return { label: "Excellent fit", className: "maina-match-badge maina-match-badge--excellent" };
  if (n >= 70) return { label: "Strong match", className: "maina-match-badge maina-match-badge--strong" };
  if (n >= 55) return { label: "Fair match", className: "maina-match-badge maina-match-badge--fair" };
  if (n >= 40) return { label: "Stretch", className: "maina-match-badge maina-match-badge--stretch" };
  return { label: "Long shot", className: "maina-match-badge maina-match-badge--long" };
}

export function MatchScoreDisplay({ score }: { score: number }) {
  const gradId = useId().replace(/:/g, "");
  const n = Math.min(100, Math.max(0, Math.round(score)));
  const tier = scoreTier(n);
  const r = 38;
  const c = 2 * Math.PI * r;
  const dash = (n / 100) * c;

  return (
    <div className="maina-match-score-ring-wrap">
      <div className="maina-match-score-ring-row">
        <div className="maina-match-score-ring-visual">
          <svg className="maina-match-score-svg" viewBox="0 0 100 100" aria-hidden>
            <defs>
              <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="var(--maina-400)" />
                <stop offset="100%" stopColor="var(--maina-600)" />
              </linearGradient>
            </defs>
            <circle className="maina-match-score-ring-bg" cx="50" cy="50" r={r} fill="none" />
            <circle
              className="maina-match-score-ring-prog"
              cx="50"
              cy="50"
              r={r}
              fill="none"
              stroke={`url(#${gradId})`}
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={`${dash} ${c}`}
              transform="rotate(-90 50 50)"
            />
          </svg>
          <div className="maina-match-score-ring-label">
            <span className="maina-match-score-ring-num">{n}</span>
            <span className="maina-match-ring-outof">/100</span>
          </div>
        </div>
        <div className="maina-match-score-meta">
          <span className="maina-match-score-caption">Score</span>
          <span className={tier.className}>{tier.label}</span>
        </div>
      </div>
    </div>
  );
}

function MatchPointRow({ item }: { item: MatchBullet }) {
  const [open, setOpen] = useState(false);
  const hasDetail = item.detail.trim().length > 0;

  if (!hasDetail) {
    return <p className="maina-match-point-single">{item.summary}</p>;
  }

  return (
    <div className="maina-match-point">
      <button
        type="button"
        className={`maina-match-point-toggle ${open ? "maina-match-point-toggle--open" : ""}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="maina-match-point-summary">{item.summary}</span>
      </button>
      {open ? <p className="maina-match-point-detail">{item.detail}</p> : null}
    </div>
  );
}

export function MatchAnalysisView({ analysis }: { analysis: MatchAnalysis }) {
  return (
    <div className="maina-match-body">
      <MatchScoreDisplay score={analysis.score} />

      {analysis.sections.map((sec, i) => (
        <section key={`${sec.title}-${i}`} className="maina-match-section">
          <h3 className="maina-match-section-title">{sec.title}</h3>
          <div className="maina-match-point-stack">
            {sec.items.map((item, j) => (
              <MatchPointRow key={j} item={item} />
            ))}
          </div>
        </section>
      ))}

      {analysis.verdict.trim() ? (
        <section className="maina-match-section maina-match-section--verdict">
          <h3 className="maina-match-section-title">Verdict</h3>
          <p className="maina-match-verdict-text">{analysis.verdict}</p>
        </section>
      ) : null}
    </div>
  );
}
