import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { MSG } from "../lib/messages";
import {
  buildApplyFormPrompt,
  buildJobQaChatPayload,
  buildJobSummaryCopilotMessages,
  buildMatchCopilotMessages,
} from "../lib/prompts";
import { parseApplyAnswersJson } from "../lib/apply-parse";
import { streamChat } from "../lib/openrouter";
import { getApiKey } from "../lib/storage";
import { getResume } from "../lib/resume";
import { parseAssistantContent } from "../lib/assistant-parse";
import { parseMatchAnalysis } from "../lib/match-parse";
import type { ApplyDraftItem, JobData, ChatMessage, MatchAnalysis } from "../lib/types";
import type { TabId } from "./tab-config";

export function useMainaPanel(embedded: boolean) {
  const [jobData, setJobData] = useState<JobData | null>(null);
  const [pageUrl, setPageUrl] = useState("");
  const [activeTab, setActiveTab] = useState<TabId>("summary");

  const [summaryText, setSummaryText] = useState("");
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryErr, setSummaryErr] = useState("");

  const [matchText, setMatchText] = useState("");
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchErr, setMatchErr] = useState("");

  const [formDraft, setFormDraft] = useState<{ items: ApplyDraftItem[] } | null>(null);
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

  const abortActive = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  const newAbort = useCallback(() => {
    abortActive();
    const c = new AbortController();
    abortRef.current = c;
    return c;
  }, [abortActive]);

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
    const job = jobData ?? (await refreshJob());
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
  }, [ensureApi, jobData, newAbort, refreshJob]);

  const runMatch = useCallback(async () => {
    const apiKey = ensureApi();
    if (!apiKey) return;
    const job = jobData ?? (await refreshJob());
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
  }, [ensureApi, jobData, newAbort, refreshJob]);

  const draftApplyFromForm = useCallback(async () => {
    const apiKey = ensureApi();
    if (!apiKey) return;
    const job = jobData ?? (await refreshJob());
    if (!job) {
      setGlobalErr("Open a job page first.");
      return;
    }
    setGlobalErr("");
    setApplyPhase("extracting");

    type ExtractResult = {
      ok?: boolean;
      fields?: { index: number; label: string; kind: string; choiceOptions?: string[] }[];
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
      index: row.i,
      label: fields[row.i]?.label ?? `Field ${row.i}`,
      answer: row.a,
    }));

    if (parsed && items.length > 0) {
      setFormDraft({ items });
      setFormDraftRaw("");
    } else {
      setFormDraft(null);
      setFormDraftRaw(
        `${accumulated}\n\n_(Could not parse structured answers; copy useful lines manually.)_`,
      );
    }
    setApplyPhase("idle");
  }, [ensureApi, jobData, newAbort, refreshJob]);

  const fillApplyOnPage = useCallback(async () => {
    if (!formDraft?.items.length) return;
    setGlobalErr("");
    try {
      const answers = formDraft.items.map((it) => ({ i: it.index, a: it.answer }));
      const res = (await chrome.runtime.sendMessage({
        type: MSG.FILL_APPLY_FIELDS,
        answers,
      })) as { ok?: boolean; message?: string };
      if (!res?.ok) setGlobalErr(res?.message ?? "Could not fill the form.");
    } catch {
      setGlobalErr("Could not reach the job page.");
    }
  }, [formDraft]);

  const sendChat = useCallback(async (userText: string) => {
    const trimmed = userText.trim();
    if (!trimmed || chatLoading) return;

    setGlobalErr("");
    setMessages((prev) => [...prev, { role: "user", content: trimmed }]);
    setInputValue("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";

    const apiKey = ensureApi();
    if (!apiKey) return;

    const currentJob = jobData ?? (await refreshJob());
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
  }, [chatLoading, ensureApi, jobData, messages, newAbort, refreshJob]);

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

  const jobContextDisplay = useMemo((): {
    title: string;
    subtitle: string;
    tone: "default" | "error";
  } => {
    if (jobData?.title) {
      const subtitle =
        jobData.company?.trim() ||
        (() => {
          try {
            if (!jobData.url) return "";
            const host = new URL(jobData.url).hostname.replace(/^www\./i, "").toLowerCase();
            if (host === "wellfound.com" || host.endsWith(".wellfound.com")) return "";
            return host;
          } catch {
            return "";
          }
        })();
      return { title: jobData.title, subtitle, tone: "default" };
    }

    if (!pageUrl) {
      return {
        title: "No tab open",
        subtitle: "Open a tab and navigate to a Wellfound job listing.",
        tone: "error",
      };
    }

    try {
      const u = new URL(pageUrl);
      const host = u.hostname.replace(/^www\./i, "").toLowerCase();
      const onWellfound = host === "wellfound.com" || host.endsWith(".wellfound.com");

      if (onWellfound) {
        return {
          title: "No job open",
          subtitle: "Open a specific job post — browsing /jobs or company pages isn’t a single listing.",
          tone: "error",
        };
      }

      return {
        title: "Not on Wellfound",
        subtitle: "This panel works on wellfound.com job posts.",
        tone: "error",
      };
    } catch {
      return {
        title: "Can’t read this page",
        subtitle: "",
        tone: "error",
      };
    }
  }, [jobData, pageUrl]);

  const matchParsed = parseAssistantContent(matchText, !matchLoading);
  const matchAnalysis: MatchAnalysis | null = useMemo(() => {
    if (!matchText.trim()) return null;
    return parseMatchAnalysis(matchText);
  }, [matchText]);

  const matchScore =
    matchAnalysis !== null
      ? matchAnalysis.score
      : matchText
        ? matchParsed.score
        : null;
  const matchBodyText = matchLoading
    ? matchText
    : matchText.replace(/^SCORE:\s*\d+\s*\n?/im, "").trim();

  const anyLoading = summaryLoading || matchLoading || chatLoading || applyPhase !== "idle";

  return {
    jobData,
    pageUrl,
    activeTab,
    setActiveTab,
    summaryText,
    summaryLoading,
    summaryErr,
    runSummary,
    matchText,
    matchLoading,
    matchErr,
    runMatch,
    matchScore,
    matchAnalysis,
    matchBodyText,
    formDraft,
    formDraftRaw,
    applyPhase,
    draftApplyFromForm,
    fillApplyOnPage,
    messages,
    chatLoading,
    inputValue,
    setInputValue,
    globalErr,
    setGlobalErr,
    sendChat,
    abortActive,
    autoResizeTextarea,
    handleChatKeyDown,
    jobContextDisplay,
    anyLoading,
    chatEndRef,
    textareaRef,
  };
}
