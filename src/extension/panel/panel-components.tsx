import { useState } from "react";
import { marked } from "marked";
import { parseAssistantContent } from "../lib/assistant-parse";
marked.setOptions({ breaks: true, gfm: true });

function copyToClipboard(text: string, setLabel: (s: string) => void) {
  navigator.clipboard
    .writeText(text)
    .then(() => {
      setLabel("Copied");
      setTimeout(() => setLabel("Copy"), 1600);
    })
    .catch(() => {
      setLabel("Failed");
      setTimeout(() => setLabel("Copy"), 1600);
    });
}

export function ScoreRing({
  value,
  caption = "Match",
}: {
  value: number;
  caption?: string;
}) {
  const pct = Math.min(100, Math.max(0, value));
  const deg = (pct / 100) * 360;
  return (
    <div
      className="maina-score-wrap"
      aria-label={`${caption} ${pct} out of 100`}
    >
      <div
        className="maina-score-ring"
        style={{ "--maina-score-deg": `${deg}deg` } as React.CSSProperties}
      >
        <div className="maina-score-inner">
          <span className="maina-score-num">{pct}</span>
          <span className="maina-score-denom">/100</span>
        </div>
      </div>
      <span className="maina-score-label">{caption}</span>
    </div>
  );
}

export function ApplyFieldBlock({
  label,
  answer,
}: {
  label: string;
  answer: string;
}) {
  const [copyLabel, setCopyLabel] = useState("Copy");
  return (
    <div className="maina-apply-field">
      <div className="maina-apply-field-top">
        <p className="maina-apply-field-q">{label}</p>
        <button
          type="button"
          className="maina-apply-field-copy"
          onClick={() => copyToClipboard(answer, setCopyLabel)}
          aria-label="Copy answer"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden
          >
            <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
            <path d="M3 10.5V3a1.5 1.5 0 011.5-1.5H11" />
          </svg>
          <span>{copyLabel}</span>
        </button>
      </div>
      <pre className="maina-apply-field-a">{answer}</pre>
    </div>
  );
}

export function PasteCard({
  text,
  question,
}: {
  text: string;
  question?: string;
}) {
  const [label, setLabel] = useState("Copy");
  return (
    <div className="maina-paste-card">
      <div className="maina-paste-card-head">
        <div className="maina-paste-card-head-left">
          <span className="maina-paste-card-title">Paste into application</span>
          {question ? <p className="maina-paste-card-q">{question}</p> : null}
        </div>
        <button
          type="button"
          className="maina-paste-copy"
          onClick={() => copyToClipboard(text, setLabel)}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden
          >
            <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
            <path d="M3 10.5V3a1.5 1.5 0 011.5-1.5H11" />
          </svg>
          {label}
        </button>
      </div>
      <pre className="maina-paste-body">{text}</pre>
    </div>
  );
}

export function MarkdownBody({
  content,
  className,
}: {
  content: string;
  className?: string;
}) {
  if (!content.trim()) return null;
  const html = marked.parse(content) as string;
  return (
    <div
      className={className ?? "maina-md-block"}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function ChatAssistantBubble({
  content,
  streamComplete,
}: {
  content: string;
  streamComplete: boolean;
}) {
  const { score, segments } = parseAssistantContent(content, streamComplete);
  return (
    <div className="maina-msg maina-msg--assistant">
      <div className="maina-ai-badge">
        <span className="maina-ai-avatar" aria-hidden>
          J
        </span>
        <span className="maina-ai-name">Job Q&amp;A</span>
      </div>
      <div className="maina-ai-body">
        {score !== null && (
          <div className="maina-score-row">
            <ScoreRing value={score} caption="Match" />
          </div>
        )}
        {segments.map((seg, i) => {
          if (seg.type === "paste") {
            return <PasteCard key={`p-${i}`} text={seg.text} />;
          }
          const html = marked.parse(seg.text || "…") as string;
          return (
            <div
              key={`m-${i}`}
              className="maina-md-block"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        })}
      </div>
    </div>
  );
}
