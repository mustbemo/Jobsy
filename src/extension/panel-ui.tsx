import { useState, useEffect, useRef, useCallback } from "react";
import { marked } from "marked";
import { MSG } from "./lib/messages";
import {
  buildApplyFormPrompt,
  buildJobQaChatPayload,
  buildJobSummaryCopilotMessages,
  buildMatchCopilotMessages,
} from "./lib/prompts";
import { parseApplyAnswersJson } from "./lib/apply-parse";
import { streamChat } from "./lib/openrouter";
import { getApiKey } from "./lib/storage";
import { getResume } from "./lib/resume";
import { parseAssistantContent } from "./lib/assistant-parse";
import type { ApplyDraftItem, JobData, ChatMessage } from "./lib/types";

marked.setOptions({ breaks: true, gfm: true });

export type MainaChatPanelProps = {
  embedded?: boolean;
  onRequestClose?: () => void;
};

type TabId = "summary" | "apply" | "match" | "chat";

const TABS: { id: TabId; label: string; hint: string }[] = [
  { id: "summary", label: "Summary", hint: "Plain-English job breakdown" },
  { id: "apply", label: "Apply", hint: "Draft apply form answers" },
  { id: "match", label: "Fit", hint: "Odds vs your resume" },
  { id: "chat", label: "Chat", hint: "Ask about this job" },
];

function copyToClipboard(text: string, setLabel: (s: string) => void) {
  navigator.clipboard.writeText(text).then(() => {
    setLabel("Copied");
    setTimeout(() => setLabel("Copy"), 1600);
  }).catch(() => {
    setLabel("Failed");
    setTimeout(() => setLabel("Copy"), 1600);
  });
}

function ScoreRing({ value, caption = "Match" }: { value: number; caption?: string }) {
  const pct = Math.min(100, Math.max(0, value));
  const deg = (pct / 100) * 360;
  return (
    <div className="maina-score-wrap" aria-label={`${caption} ${pct} out of 100`}>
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

function PasteCard({ text, question }: { text: string; question?: string }) {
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
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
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

function MarkdownBody({ content, className }: { content: string; className?: string }) {
  if (!content.trim()) return null;
  const html = marked.parse(content) as string;
  return (
    <div
      className={className ?? "maina-md-block"}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function ChatAssistantBubble({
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
        <span className="maina-ai-avatar">M</span>
        <span className="maina-ai-name">Job Q&A</span>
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
            <div key={`m-${i}`} className="maina-md-block" dangerouslySetInnerHTML={{ __html: html }} />
          );
        })}
      </div>
    </div>
  );
}

export function MainaChatPanel({ embedded = false, onRequestClose }: MainaChatPanelProps) {
  const [jobData, setJobData] = useState<JobData | null>(null);
  const [pageUrl, setPageUrl] = useState("");
  const [activeTab, setActiveTab] = useState<TabId>("summary");

  const [summaryText, setSummaryText] = useState("");
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryErr, setSummaryErr] = useState("");

  const [matchText, setMatchText] = useState("");
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchErr, setMatchErr] = useState("");

  const [formDraft, setFormDraft] = useState<{ intro: string; items: ApplyDraftItem[] } | null>(null);
  const [formDraftRaw, setFormDraftRaw] = useState("");
  const [applyPhase, setApplyPhase] = useState<"idle" | "extracting" | "generating">("idle");

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [globalErr, setGlobalErr] = useState("");

  const abortRef = useRef<AbortController | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const jobKey = jobData?.url ?? "";

  useEffect(() => {
    setSummaryText("");
    setSummaryErr("");
    setMatchText("");
    setMatchErr("");
    setFormDraft(null);
    setFormDraftRaw("");
    setMessages([]);
    setGlobalErr("");
  }, [jobKey]);

  const fetchJobData = useCallback(() => {
    chrome.runtime
      .sendMessage({ type: MSG.GET_JOB_DATA })
      .then((res) => {
        if (res?.data) {
          setJobData(res.data);
          setPageUrl(res.data.url ?? "");
        } else {
          setJobData(null);
        }
      })
      .catch(() => setJobData(null));

    if (embedded) {
      setPageUrl(window.location.href);
      return;
    }

    chrome.tabs?.query({ active: true, lastFocusedWindow: true })
      .then(([tab]) => {
        if (tab?.url) setPageUrl(tab.url);
      })
      .catch(() => {});
  }, [embedded]);

  useEffect(() => {
    if (embedded) setPageUrl(window.location.href);
  }, [embedded]);

  useEffect(() => {
    fetchJobData();
  }, [fetchJobData]);

  useEffect(() => {
    function onMessage(message: { type?: string; url?: string }) {
      if (message?.type === MSG.TAB_URL_CHANGED) {
        if (message.url) setPageUrl(message.url);
        setTimeout(fetchJobData, 800);
      }
    }
    chrome.runtime.onMessage.addListener(onMessage);
    return () => chrome.runtime.onMessage.removeListener(onMessage);
  }, [fetchJobData]);

  useEffect(() => {
    if (activeTab !== "chat") return;
    requestAnimationFrame(() => {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    });
  }, [messages, activeTab]);

  function abortActive() {
    abortRef.current?.abort();
    abortRef.current = null;
  }

  function newAbort() {
    abortActive();
    const c = new AbortController();
    abortRef.current = c;
    return c;
  }

  const ensureApi = useCallback((): string | null => {
    const k = getApiKey();
    if (!k) {
      setGlobalErr("No API key. Add OPENROUTER_API_KEY to .env and rebuild.");
      return null;
    }
    setGlobalErr("");
    return k;
  }, []);

  const refreshJob = useCallback(async (): Promise<JobData | null> => {
    try {
      const res = await chrome.runtime.sendMessage({ type: MSG.GET_JOB_DATA });
      if (res?.data) {
        setJobData(res.data);
        return res.data as JobData;
      }
    } catch { /* ignore */ }
    return jobData;
  }, [jobData]);

  const runSummary = useCallback(async () => {
    const apiKey = ensureApi();
    if (!apiKey) return;
    let job = jobData ?? (await refreshJob());
    if (!job) {
      setSummaryErr("Open a job page first.");
      return;
    }
    setSummaryErr("");
    setSummaryLoading(true);
    setSummaryText("");
    const ctrl = newAbort();
    try {
      const msgs = buildJobSummaryCopilotMessages(job);
      let acc = "";
      for await (const chunk of streamChat(apiKey, msgs, ctrl.signal)) {
        if (chunk.done) break;
        acc += chunk.content;
        setSummaryText(acc);
      }
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setSummaryErr(err instanceof Error ? err.message : "Something went wrong");
      }
    } finally {
      setSummaryLoading(false);
      abortRef.current = null;
    }
  }, [ensureApi, jobData, refreshJob]);

  const runMatch = useCallback(async () => {
    const apiKey = ensureApi();
    if (!apiKey) return;
    let job = jobData ?? (await refreshJob());
    if (!job) {
      setMatchErr("Open a job page first.");
      return;
    }
    setMatchErr("");
    setMatchLoading(true);
    setMatchText("");
    const ctrl = newAbort();
    try {
      const resume = getResume();
      const msgs = buildMatchCopilotMessages(job, resume);
      let acc = "";
      for await (const chunk of streamChat(apiKey, msgs, ctrl.signal)) {
        if (chunk.done) break;
        acc += chunk.content;
        setMatchText(acc);
      }
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setMatchErr(err instanceof Error ? err.message : "Something went wrong");
      }
    } finally {
      setMatchLoading(false);
      abortRef.current = null;
    }
  }, [ensureApi, jobData, refreshJob]);

  const draftApplyFromForm = useCallback(async () => {
    const apiKey = ensureApi();
    if (!apiKey) return;
    let job = jobData ?? (await refreshJob());
    if (!job) {
      setGlobalErr("Open a job page first.");
      return;
    }
    setGlobalErr("");
    setApplyPhase("extracting");

    type ExtractResult = {
      ok?: boolean;
      fields?: { index: number; label: string; kind: string }[];
      message?: string;
    };

    let extractResult: ExtractResult;
    try {
      extractResult = await chrome.runtime.sendMessage({ type: MSG.EXTRACT_APPLY_FIELDS });
    } catch {
      setGlobalErr("Could not reach the job page.");
      setApplyPhase("idle");
      return;
    }

    if (!extractResult?.ok || !extractResult.fields?.length) {
      setGlobalErr(extractResult?.message ?? "Could not read the apply form.");
      setApplyPhase("idle");
      return;
    }

    const fields = extractResult.fields;
    setApplyPhase("generating");
    const resume = getResume();
    const payload = buildApplyFormPrompt(resume, job, fields);
    const ctrl = newAbort();
    let accumulated = "";
    try {
      for await (const chunk of streamChat(apiKey, payload, ctrl.signal)) {
        if (chunk.done) break;
        accumulated += chunk.content;
      }
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setGlobalErr(err instanceof Error ? err.message : "Something went wrong");
      }
      setApplyPhase("idle");
      abortRef.current = null;
      return;
    } finally {
      abortRef.current = null;
    }

    if (ctrl.signal.aborted) {
      setApplyPhase("idle");
      return;
    }

    const parsed = parseApplyAnswersJson(accumulated);
    const sorted = parsed ? [...parsed].sort((a, b) => a.i - b.i) : [];
    const items: ApplyDraftItem[] = sorted.map((row) => ({
      label: fields[row.i]?.label ?? `Field ${row.i}`,
      answer: row.a,
    }));

    const intro =
      "Suggested answers — verify before submitting. Copy each block into the matching field.";

    if (parsed && items.length > 0) {
      setFormDraft({ intro, items });
      setFormDraftRaw("");
    } else {
      setFormDraft(null);
      setFormDraftRaw(
        `${accumulated}\n\n_(Could not parse structured answers; copy useful lines manually.)_`,
      );
    }
    setApplyPhase("idle");
  }, [ensureApi, jobData, refreshJob]);

  const sendChat = useCallback(async (userText: string) => {
    const trimmed = userText.trim();
    if (!trimmed || chatLoading) return;

    setGlobalErr("");
    setMessages((prev) => [...prev, { role: "user", content: trimmed }]);
    setInputValue("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";

    const apiKey = ensureApi();
    if (!apiKey) return;

    let currentJob = jobData ?? (await refreshJob());
    if (!currentJob) {
      setGlobalErr("No job data. Open a Wellfound job first.");
      setMessages((prev) => prev.slice(0, -1));
      return;
    }

    const resume = getResume();
    const historyForPayload = messages;
    const payload = buildJobQaChatPayload(resume, currentJob, historyForPayload, trimmed);

    setChatLoading(true);
    const ctrl = newAbort();
    setMessages((prev) => [...prev, { role: "assistant", content: "" }]);

    let accumulated = "";
    try {
      for await (const chunk of streamChat(apiKey, payload, ctrl.signal)) {
        if (chunk.done) break;
        accumulated += chunk.content;
        const text = accumulated;
        setMessages((prev) => {
          const next = [...prev];
          next[next.length - 1] = { role: "assistant", content: text };
          return next;
        });
      }
    } catch (err) {
      if (!ctrl.signal.aborted) {
        setGlobalErr(err instanceof Error ? err.message : "Something went wrong");
        setMessages((prev) => {
          if (prev.length && prev[prev.length - 1].content === "") {
            return prev.slice(0, -1);
          }
          return prev;
        });
      }
    } finally {
      setChatLoading(false);
      abortRef.current = null;
    }
  }, [chatLoading, ensureApi, jobData, messages, refreshJob]);

  function autoResizeTextarea() {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 120) + "px";
  }

  function handleChatKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendChat(inputValue);
    }
  }

  function contextBadgeText(): string {
    if (jobData?.title) {
      const co = jobData.company ? ` · ${jobData.company}` : "";
      return `${jobData.title}${co}`;
    }
    if (!pageUrl) return "No tab";
    try {
      const u = new URL(pageUrl);
      if (u.hostname.includes("wellfound")) {
        const slug = u.searchParams.get("job_listing_slug");
        if (slug) return slug.replace(/-/g, " ").slice(0, 42);
        return (u.pathname || "/jobs").slice(0, 36);
      }
      return u.hostname;
    } catch {
      return "Context";
    }
  }

  const matchParsed = parseAssistantContent(matchText, !matchLoading);
  const matchScore = matchText ? matchParsed.score : null;
  const matchBodyText = matchLoading
    ? matchText
    : matchText.replace(/^SCORE:\s*\d+\s*\n?/im, "").trim();

  const anyLoading = summaryLoading || matchLoading || chatLoading || applyPhase !== "idle";

  return (
    <main className={`maina-panel${embedded ? " maina-panel--embed" : ""}`}>
      <header className="maina-header">
        <div className="maina-logo">
          <span className="maina-logo-icon">M</span>
          <span className="maina-logo-text">Maina</span>
        </div>
        {embedded && onRequestClose ? (
          <button
            type="button"
            className="maina-header-close"
            onClick={onRequestClose}
            aria-label="Close panel"
          >
            ×
          </button>
        ) : null}
      </header>

      <nav className="maina-tabs" aria-label="Maina sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`maina-tab ${activeTab === t.id ? "maina-tab--active" : ""}`}
            onClick={() => setActiveTab(t.id)}
            title={t.hint}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <div className="maina-header-rule" aria-hidden />

      <section className="maina-tab-panel">
        {!jobData && (
          <div className="maina-copilot-empty">
            <p className="maina-copilot-empty-title">No job detected</p>
            <p className="maina-copilot-empty-sub">Open a Wellfound job to use the copilots.</p>
          </div>
        )}

        {jobData && activeTab === "summary" && (
          <div className="maina-copilot-pane">
            <p className="maina-copilot-lead">
              Plain-English breakdown of this posting — role, level, responsibilities, and qualifications.
            </p>
            <div className="maina-copilot-actions">
              <button
                type="button"
                className="maina-copilot-primary"
                onClick={() => void runSummary()}
                disabled={summaryLoading}
              >
                {summaryLoading ? "Generating…" : summaryText ? "Regenerate" : "Generate summary"}
              </button>
              {summaryLoading ? (
                <button type="button" className="maina-copilot-ghost" onClick={abortActive}>
                  Stop
                </button>
              ) : null}
            </div>
            {summaryErr ? <p className="maina-copilot-error">{summaryErr}</p> : null}
            <div className="maina-copilot-output">
              {summaryText ? (
                <div className="maina-copilot-card">
                  <div className="maina-ai-badge maina-ai-badge--inline">
                    <span className="maina-ai-avatar">S</span>
                    <span className="maina-ai-name">Summary copilot</span>
                  </div>
                  <MarkdownBody content={summaryText} />
                </div>
              ) : (
                !summaryLoading && (
                  <p className="maina-copilot-placeholder">Output appears here after you generate.</p>
                )
              )}
            </div>
          </div>
        )}

        {jobData && activeTab === "apply" && (
          <div className="maina-copilot-pane">
            <div className="maina-apply-block">
              <h3 className="maina-apply-block-title">Modal form fields</h3>
              <p className="maina-apply-block-desc">
                Opens the apply flow, reads each question, and drafts answers from your resume (structured JSON copilot).
              </p>
              <button
                type="button"
                className="maina-copilot-primary"
                onClick={() => void draftApplyFromForm()}
                disabled={anyLoading}
              >
                {applyPhase === "extracting"
                  ? "Opening form…"
                  : applyPhase === "generating"
                    ? "Drafting answers…"
                    : "Draft answers from open form"}
              </button>
            </div>

            {formDraft?.items.length ? (
              <div className="maina-apply-results">
                <p className="maina-apply-results-intro">{formDraft.intro}</p>
                {formDraft.items.map((item, i) => (
                  <PasteCard key={i} text={item.answer} question={item.label} />
                ))}
              </div>
            ) : null}
            {formDraftRaw ? (
              <div className="maina-copilot-card maina-copilot-card--tight">
                <MarkdownBody content={formDraftRaw} />
              </div>
            ) : null}
          </div>
        )}

        {jobData && activeTab === "match" && (
          <div className="maina-copilot-pane">
            <p className="maina-copilot-lead">
              Honest fit vs your resume: estimated interview odds, strengths, gaps, and what to improve.
            </p>
            <div className="maina-copilot-actions">
              <button
                type="button"
                className="maina-copilot-primary"
                onClick={() => void runMatch()}
                disabled={matchLoading}
              >
                {matchLoading ? "Analyzing…" : matchText ? "Regenerate analysis" : "Run fit analysis"}
              </button>
              {matchLoading ? (
                <button type="button" className="maina-copilot-ghost" onClick={abortActive}>
                  Stop
                </button>
              ) : null}
            </div>
            {matchErr ? <p className="maina-copilot-error">{matchErr}</p> : null}
            <div className="maina-copilot-output">
              {matchText ? (
                <div className="maina-copilot-card">
                  <div className="maina-ai-badge maina-ai-badge--inline">
                    <span className="maina-ai-avatar">F</span>
                    <span className="maina-ai-name">Fit copilot</span>
                  </div>
                  {matchScore !== null && (
                    <div className="maina-score-row maina-score-row--match">
                      <ScoreRing value={matchScore} caption="Interview odds" />
                    </div>
                  )}
                  <MarkdownBody content={matchBodyText} />
                </div>
              ) : (
                !matchLoading && (
                  <p className="maina-copilot-placeholder">Analysis appears here. Not a guarantee — use as a guide.</p>
                )
              )}
            </div>
          </div>
        )}

        {jobData && activeTab === "chat" && (
          <div className="maina-chat-tab">
            <div className="maina-chat-messages maina-chat-messages--scroll">
              {messages.length === 0 && (
                <div className="maina-chat-empty maina-chat-empty--compact">
                  <p className="maina-chat-empty-title">Ask anything about this job</p>
                  <p className="maina-chat-empty-sub">
                    This copilot only handles Q&A on the posting and your background — not form filling.
                  </p>
                </div>
              )}
              {messages.map((msg, i) => {
                const isLastAssistant = msg.role === "assistant" && i === messages.length - 1;
                const streamComplete = !(chatLoading && isLastAssistant);
                return msg.role === "assistant" ? (
                  <div key={i} className="maina-turn maina-turn--assistant">
                    <ChatAssistantBubble content={msg.content} streamComplete={streamComplete} />
                  </div>
                ) : (
                  <div key={i} className="maina-turn maina-turn--user">
                    <div className="maina-msg maina-msg--user">
                      <div className="maina-msg-content">{msg.content}</div>
                    </div>
                  </div>
                );
              })}
              <div ref={chatEndRef} />
            </div>
          </div>
        )}
      </section>

      <div className="maina-bottom maina-bottom--tabs">
        <div className="maina-bottom-inner">
          <div
            className="maina-context-badge"
            title={pageUrl || undefined}
            role="status"
          >
            <span className={`maina-context-dot ${jobData ? "maina-context-dot--live" : ""}`} />
            <span className="maina-context-badge-text">{contextBadgeText()}</span>
          </div>

          {globalErr ? (
            <div className="maina-chat-error maina-chat-error--compact">
              <p>{globalErr}</p>
              <button type="button" onClick={() => setGlobalErr("")}>Dismiss</button>
            </div>
          ) : null}

          {activeTab === "chat" && jobData ? (
            <div className="maina-input-row">
              <textarea
                ref={textareaRef}
                className="maina-textarea"
                placeholder="Ask about this role…"
                value={inputValue}
                onChange={(e) => {
                  setInputValue(e.target.value);
                  autoResizeTextarea();
                }}
                onKeyDown={handleChatKeyDown}
                disabled={chatLoading}
                rows={2}
              />
              {chatLoading ? (
                <button
                  type="button"
                  className="maina-send-btn maina-send-btn--stop"
                  onClick={abortActive}
                  aria-label="Stop"
                >
                  ■
                </button>
              ) : (
                <button
                  type="button"
                  className="maina-send-btn"
                  onClick={() => void sendChat(inputValue)}
                  disabled={!inputValue.trim()}
                  aria-label="Send"
                >
                  ↑
                </button>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </main>
  );
}
