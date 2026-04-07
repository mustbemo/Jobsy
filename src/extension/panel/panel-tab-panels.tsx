import type { ReactNode, RefObject } from "react";
import type { ApplyDraftItem, ChatMessage, JobData, MatchAnalysis } from "../lib/types";
import type { TabId } from "./tab-config";
import {
  IconFormDraft,
  IconLayers,
  IconLoaderDots,
  IconMatchRun,
  IconRefresh,
  IconSquarePen,
  IconStop,
} from "./panel-action-icons";
import { ApplyFieldBlock, ChatAssistantBubble, MarkdownBody } from "./panel-components";
import { MatchAnalysisView, MatchScoreDisplay } from "./panel-match-view";
import { SectionLoading } from "./panel-section-loading";

const SECTION_SUMMARY = {
  title: "Summarize this job",
  description:
    "A short, plain-English read of this posting — the role, skills they care about, and what the job is really about.",
};

const SECTION_APPLY = {
  title: "Help with this application",
  description:
    "Keep this job’s apply form on screen, then we suggest answers from your resume. You paste them in or use Fill form — you choose what gets sent.",
};

const SECTION_MATCH = {
  title: "Match your resume to this job",
  description:
    "A simple fit score and reasons how your background lines up — tap a line for more detail. Guidance only, not a hiring decision.",
};

const SECTION_ASK = {
  title: "Ask about this job",
  description:
    "Q&A on the posting and your background — not filling application forms for you.",
};

function CopilotEmptyMessage(props: { title: string; description: string }) {
  const { title, description } = props;
  return (
    <div className="maina-copilot-empty-message">
      <p className="maina-copilot-pane-empty-title">{title}</p>
      <p className="maina-copilot-pane-empty-desc">{description}</p>
    </div>
  );
}

function CopilotFooterRow(props: {
  busy: boolean;
  onStop: () => void;
  onPrimary: () => void;
  primaryDisabled?: boolean;
  primaryLabel: string;
  primaryIcon: ReactNode;
}) {
  const { busy, onStop, onPrimary, primaryDisabled, primaryLabel, primaryIcon } = props;
  return (
    <div className="maina-copilot-pane-footer">
      <div className="maina-copilot-pane-footer-row">
        <button
          type="button"
          className="maina-copilot-primary maina-copilot-primary--grow"
          disabled={primaryDisabled}
          onClick={onPrimary}
        >
          <span className="maina-copilot-primary-inner">
            {primaryIcon}
            <span>{primaryLabel}</span>
          </span>
        </button>
        {busy ? (
          <button type="button" className="maina-copilot-stop-icon" onClick={onStop} aria-label="Stop">
            <IconStop />
          </button>
        ) : null}
      </div>
    </div>
  );
}

function ApplyCopilotFooterRow(props: {
  busy: boolean;
  onStop: () => void;
  showFillAndRedo: boolean;
  onFillPage: () => void;
  onDraftOrRedo: () => void;
  draftRedoDisabled: boolean;
  applyFooterLabel: string;
  applyFooterIcon: ReactNode;
}) {
  const {
    busy,
    onStop,
    showFillAndRedo,
    onFillPage,
    onDraftOrRedo,
    draftRedoDisabled,
    applyFooterLabel,
    applyFooterIcon,
  } = props;

  if (showFillAndRedo) {
    return (
      <div className="maina-copilot-pane-footer">
        <div className="maina-copilot-pane-footer-row maina-copilot-footer-row--twin">
          <button
            type="button"
            className="maina-copilot-secondary maina-copilot-secondary--grow maina-copilot-btn--twin"
            disabled={draftRedoDisabled}
            onClick={onDraftOrRedo}
            title="Regenerate all answers with AI (same questions)"
          >
            <span className="maina-copilot-secondary-inner">
              <IconRefresh />
              <span>Redo</span>
            </span>
          </button>
          <button
            type="button"
            className="maina-copilot-primary maina-copilot-primary--grow maina-copilot-btn--twin"
            onClick={onFillPage}
            title="Insert drafted answers into the open application form on this page"
          >
            <span className="maina-copilot-primary-inner">
              <IconFormDraft />
              <span>Fill form</span>
            </span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <CopilotFooterRow
      busy={busy}
      onStop={onStop}
      onPrimary={onDraftOrRedo}
      primaryDisabled={draftRedoDisabled}
      primaryLabel={applyFooterLabel}
      primaryIcon={applyFooterIcon}
    />
  );
}

type PanelTabPanelsProps = {
  jobData: JobData | null;
  activeTab: TabId;
  summaryText: string;
  summaryLoading: boolean;
  summaryErr: string;
  runSummary: () => void;
  matchText: string;
  matchLoading: boolean;
  matchErr: string;
  runMatch: () => void;
  matchScore: number | null;
  matchAnalysis: MatchAnalysis | null;
  matchBodyText: string;
  formDraft: { items: ApplyDraftItem[] } | null;
  formDraftRaw: string;
  applyPhase: "idle" | "extracting" | "generating";
  draftApplyFromForm: () => void;
  fillApplyOnPage: () => void;
  anyLoading: boolean;
  messages: ChatMessage[];
  chatLoading: boolean;
  chatEndRef: RefObject<HTMLDivElement | null>;
  abortActive: () => void;
};

export function PanelTabPanels(props: PanelTabPanelsProps) {
  const {
    jobData,
    activeTab,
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
    anyLoading,
    messages,
    chatLoading,
    chatEndRef,
    abortActive,
  } = props;

  const summaryHasContent = !!summaryText.trim();
  const applyHasOutput = (formDraft?.items.length ?? 0) > 0 || !!formDraftRaw;
  const applyBusy = applyPhase !== "idle";
  const matchHasContent = !!matchText.trim();
  function summaryFooterLabel() {
    if (summaryLoading) return "Generating…";
    if (summaryHasContent) return "Refresh insight";
    return "Get insight";
  }

  function applyFooterLabel() {
    if (applyPhase === "extracting") return "Reading form…";
    if (applyPhase === "generating") return "Drafting…";
    if (applyHasOutput) return "Redo answers";
    return "Draft answers";
  }

  function matchFooterLabel() {
    if (matchLoading) return "Analyzing…";
    if (matchHasContent) return "Recheck match";
    return "Check match";
  }

  return (
    <>
      {!jobData && (
        <div className="maina-copilot-empty maina-copilot-empty--fill">
          <p className="maina-copilot-empty-title">No job detected</p>
          <p className="maina-copilot-empty-sub">Open a Wellfound job to use the copilots.</p>
        </div>
      )}

      {jobData && activeTab === "summary" && (
        <div
          id="maina-tabpanel-summary"
          role="tabpanel"
          aria-labelledby="maina-tab-summary"
          className="maina-copilot-pane maina-copilot-pane--footed"
        >
          <div
            className={`maina-copilot-pane-body${
              !summaryHasContent ? " maina-copilot-pane-body--center-placeholder" : ""
            }`}
          >
            {!summaryHasContent && !summaryLoading ? (
              <CopilotEmptyMessage title={SECTION_SUMMARY.title} description={SECTION_SUMMARY.description} />
            ) : null}

            {summaryLoading && !summaryHasContent ? (
              <SectionLoading label="Generating insight…" />
            ) : null}

            {summaryErr ? <p className="maina-copilot-error">{summaryErr}</p> : null}

            {summaryHasContent ? (
              <div className="maina-insight-output">
                <MarkdownBody content={summaryText} className="maina-md-block maina-md-block--insight" />
              </div>
            ) : null}
          </div>

          <CopilotFooterRow
            busy={summaryLoading}
            onStop={abortActive}
            onPrimary={() => void runSummary()}
            primaryDisabled={summaryLoading}
            primaryLabel={summaryFooterLabel()}
            primaryIcon={
              summaryLoading ? (
                <IconLoaderDots />
              ) : summaryHasContent ? (
                <IconRefresh />
              ) : (
                <IconLayers />
              )
            }
          />
        </div>
      )}

      {jobData && activeTab === "apply" && (
        <div
          id="maina-tabpanel-apply"
          role="tabpanel"
          aria-labelledby="maina-tab-apply"
          className="maina-copilot-pane maina-copilot-pane--footed"
        >
          <div
            className={`maina-copilot-pane-body${
              !applyHasOutput || applyBusy ? " maina-copilot-pane-body--center-placeholder" : ""
            }`}
          >
            {!applyHasOutput && !applyBusy ? (
              <CopilotEmptyMessage title={SECTION_APPLY.title} description={SECTION_APPLY.description} />
            ) : null}

            {applyPhase === "extracting" ? (
              <SectionLoading label="Reading the form on the page…" />
            ) : null}

            {applyPhase === "generating" ? (
              <SectionLoading label="Drafting answers…" />
            ) : null}

            {!applyBusy && formDraft?.items.length
              ? formDraft.items.map((item, i) => (
                  <ApplyFieldBlock key={`${item.index}-${i}`} label={item.label} answer={item.answer} />
                ))
              : null}

            {!applyBusy && formDraftRaw ? (
              <div className="maina-copilot-raw-md">
                <MarkdownBody content={formDraftRaw} />
              </div>
            ) : null}
          </div>

          <ApplyCopilotFooterRow
            busy={applyBusy}
            onStop={abortActive}
            showFillAndRedo={!applyBusy && (formDraft?.items.length ?? 0) > 0}
            onFillPage={() => void fillApplyOnPage()}
            onDraftOrRedo={() => void draftApplyFromForm()}
            draftRedoDisabled={anyLoading}
            applyFooterLabel={applyFooterLabel()}
            applyFooterIcon={
              applyBusy ? (
                <IconLoaderDots />
              ) : applyHasOutput ? (
                <IconRefresh />
              ) : (
                <IconSquarePen />
              )
            }
          />
        </div>
      )}

      {jobData && activeTab === "match" && (
        <div
          id="maina-tabpanel-match"
          role="tabpanel"
          aria-labelledby="maina-tab-match"
          className="maina-copilot-pane maina-copilot-pane--footed"
        >
          <div
            className={`maina-copilot-pane-body${
              !matchHasContent ? " maina-copilot-pane-body--center-placeholder" : ""
            }`}
          >
            {!matchHasContent && !matchLoading ? (
              <CopilotEmptyMessage title={SECTION_MATCH.title} description={SECTION_MATCH.description} />
            ) : null}

            {matchErr ? <p className="maina-copilot-error">{matchErr}</p> : null}

            {matchLoading && !matchHasContent ? (
              <SectionLoading label="Analyzing your resume against this posting…" />
            ) : null}

            {matchAnalysis ? <MatchAnalysisView analysis={matchAnalysis} /> : null}

            {matchLoading && matchHasContent && !matchAnalysis ? (
              <pre className="maina-match-stream">{matchText}</pre>
            ) : null}

            {!matchLoading && matchHasContent && !matchAnalysis ? (
              <div className="maina-match-fallback">
                {matchScore !== null ? <MatchScoreDisplay score={matchScore} /> : null}
                <MarkdownBody content={matchBodyText || matchText} className="maina-md-block maina-md-block--tight" />
              </div>
            ) : null}
          </div>

          <CopilotFooterRow
            busy={matchLoading}
            onStop={abortActive}
            onPrimary={() => void runMatch()}
            primaryDisabled={matchLoading}
            primaryLabel={matchFooterLabel()}
            primaryIcon={matchLoading ? <IconLoaderDots /> : matchHasContent ? <IconRefresh /> : <IconMatchRun />}
          />
        </div>
      )}

      {jobData && activeTab === "chat" && (
        <div
          id="maina-tabpanel-chat"
          role="tabpanel"
          aria-labelledby="maina-tab-chat"
          className="maina-copilot-pane maina-copilot-pane--footed"
        >
          <div
            className={`maina-copilot-pane-body maina-chat-messages maina-chat-messages--scroll${
              messages.length === 0 ? " maina-copilot-pane-body--center-placeholder" : ""
            }`}
          >
            {messages.length === 0 ? (
              <CopilotEmptyMessage title={SECTION_ASK.title} description={SECTION_ASK.description} />
            ) : (
              <>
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
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
