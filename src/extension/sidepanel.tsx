import { useState, useEffect, useRef, useCallback } from "react";
import { createRoot } from "react-dom/client";
import { marked } from "marked";
import { MSG } from "./lib/messages";
import { ACTION_BUTTONS, buildChatPayload } from "./lib/prompts";
import { streamChat } from "./lib/openrouter";
import { getApiKey } from "./lib/storage";
import { getResume } from "./lib/resume";
import type { JobData, ChatMessage } from "./lib/types";

marked.setOptions({ breaks: true, gfm: true });

const COPYABLE_KEYWORDS = [
  "write", "draft", "note", "cover letter", "application",
  "apply", "respond", "answer", "fill", "message", "email",
  "intro", "introduction", "pitch", "summary for",
];

function isCopyablePrompt(prompt: string): boolean {
  const lower = prompt.toLowerCase();
  return COPYABLE_KEYWORDS.some((kw) => lower.includes(kw));
}

function copyToClipboard(text: string, setCb: (s: string) => void) {
  navigator.clipboard.writeText(text).then(() => {
    setCb("Copied!");
    setTimeout(() => setCb("Copy"), 1500);
  }).catch(() => {
    setCb("Failed");
    setTimeout(() => setCb("Copy"), 1500);
  });
}

function AssistantMessage({ content, copyable }: { content: string; copyable: boolean }) {
  const [copyLabel, setCopyLabel] = useState("Copy");
  const html = marked.parse(content || "Thinking...") as string;

  return (
    <div className="maina-msg maina-msg--assistant">
      <div className="maina-ai-badge">
        <span className="maina-ai-avatar">M</span>
        <span className="maina-ai-name">Maina</span>
      </div>
      <div className="maina-ai-body" dangerouslySetInnerHTML={{ __html: html }} />
      {copyable && content.length > 20 && (
        <button
          className="maina-copy-btn"
          onClick={() => copyToClipboard(content, setCopyLabel)}
        >
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M3 10.5V3a1.5 1.5 0 011.5-1.5H11"/></svg>
          {copyLabel}
        </button>
      )}
    </div>
  );
}

function SidePanel() {
  const [jobData, setJobData] = useState<JobData | null>(null);
  const [pageUrl, setPageUrl] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [copyableIndices, setCopyableIndices] = useState<Set<number>>(new Set());
  const [isStreaming, setIsStreaming] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [error, setError] = useState("");

  const abortRef = useRef<AbortController | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const scrollToBottom = useCallback(() => {
    requestAnimationFrame(() => {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    });
  }, []);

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

    chrome.tabs?.query({ active: true, lastFocusedWindow: true })
      .then(([tab]) => {
        if (tab?.url) setPageUrl(tab.url);
      })
      .catch(() => {});
  }, []);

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
    scrollToBottom();
  }, [messages, scrollToBottom]);

  function autoResizeTextarea() {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 120) + "px";
  }

  const sendMessage = useCallback(async (userText: string) => {
    if (!userText.trim() || isStreaming) return;

    setError("");
    const trimmed = userText.trim();
    const userMsg: ChatMessage = { role: "user", content: trimmed };
    const shouldCopy = isCopyablePrompt(trimmed);

    setMessages((prev) => [...prev, userMsg]);
    setInputValue("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
    setIsStreaming(true);

    const apiKey = getApiKey();
    if (!apiKey) {
      setError("No API key configured. Rebuild extension with OPENROUTER_API_KEY in .env");
      setIsStreaming(false);
      return;
    }

    let currentJob = jobData;
    try {
      const res = await chrome.runtime.sendMessage({ type: MSG.GET_JOB_DATA });
      if (res?.data) {
        currentJob = res.data;
        setJobData(res.data);
      }
    } catch { /* use cached */ }

    if (!currentJob) {
      setError("No job data found. Navigate to a Wellfound job page first.");
      setIsStreaming(false);
      return;
    }

    const resume = getResume();
    const payload = buildChatPayload(resume, currentJob, messages, trimmed);
    const controller = new AbortController();
    abortRef.current = controller;

    setMessages((prev) => [...prev, { role: "assistant", content: "" }]);

    if (shouldCopy) {
      setCopyableIndices((prev) => {
        const next = new Set(prev);
        next.add(messages.length + 1);
        return next;
      });
    }

    let accumulated = "";
    try {
      for await (const chunk of streamChat(apiKey, payload, controller.signal)) {
        if (chunk.done) break;
        accumulated += chunk.content;
        const text = accumulated;
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = { role: "assistant", content: text };
          return updated;
        });
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      const msg = err && typeof err === "object" && "message" in err
        ? (err as { message: string }).message
        : "Something went wrong";
      setError(msg);
      setMessages((prev) => {
        if (prev.length > 0 && prev[prev.length - 1].content === "") {
          return prev.slice(0, -1);
        }
        return prev;
      });
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  }, [isStreaming, jobData, messages]);

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(inputValue);
    }
  }

  function contextLabel(): string {
    if (jobData) return `${jobData.title} · ${jobData.company}`;
    if (!pageUrl) return "No page connected";
    try {
      const u = new URL(pageUrl);
      return u.hostname + u.pathname.slice(0, 30);
    } catch {
      return "wellfound.com";
    }
  }

  return (
    <main className="maina-panel">
      <header className="maina-header">
        <div className="maina-logo">
          <span className="maina-logo-icon">M</span>
          <span className="maina-logo-text">Maina</span>
        </div>
      </header>

      <section className="maina-chat">
        <div className="maina-chat-messages">
          {messages.length === 0 && !error && (
            <div className="maina-chat-empty">
              <div className="maina-empty-icon">✦</div>
              <p className="maina-chat-empty-title">
                {jobData ? "Ready to analyze" : "No job page open"}
              </p>
              <p className="maina-chat-empty-sub">
                {jobData
                  ? "Ask anything about this job, or try a quick action."
                  : "Open a Wellfound job page to get started."}
              </p>
              {jobData && (
                <div className="maina-quick-actions">
                  {ACTION_BUTTONS.map((btn) => (
                    <button
                      key={btn.id}
                      className="maina-quick-btn"
                      onClick={() => sendMessage(btn.prompt)}
                      disabled={isStreaming}
                    >
                      <span>{btn.icon}</span> {btn.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {messages.map((msg, i) => (
            msg.role === "assistant"
              ? <AssistantMessage key={i} content={msg.content} copyable={copyableIndices.has(i)} />
              : <div key={i} className="maina-msg maina-msg--user">
                  <div className="maina-msg-content">{msg.content}</div>
                </div>
          ))}

          {error && (
            <div className="maina-chat-error">
              <p>{error}</p>
              <button onClick={() => setError("")}>Dismiss</button>
            </div>
          )}

          <div ref={chatEndRef} />
        </div>
      </section>

      <div className="maina-bottom">
        <div className="maina-input-bar">
          <textarea
            ref={textareaRef}
            className="maina-input"
            placeholder={jobData ? "Ask about this job..." : "Open a job page first..."}
            value={inputValue}
            onChange={(e) => { setInputValue(e.target.value); autoResizeTextarea(); }}
            onKeyDown={handleKeyDown}
            disabled={isStreaming || !jobData}
            rows={2}
          />
          {isStreaming ? (
            <button
              className="maina-send-btn maina-send-btn--stop"
              onClick={() => abortRef.current?.abort()}
              aria-label="Stop"
            >
              ■
            </button>
          ) : (
            <button
              className="maina-send-btn"
              onClick={() => sendMessage(inputValue)}
              disabled={!inputValue.trim() || !jobData}
              aria-label="Send"
            >
              ↑
            </button>
          )}
        </div>

        <div className="maina-context-pill" title={pageUrl}>
          <span className={`maina-context-indicator ${jobData ? "maina-context-indicator--on" : ""}`} />
          <span className="maina-context-text">{contextLabel()}</span>
        </div>
      </div>
    </main>
  );
}

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(<SidePanel />);
}
