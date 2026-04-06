import { useMainaPanel } from "./use-maina-panel";
import type { MainaChatPanelProps } from "./panel-types";
import { PanelBottomBar, PanelHeader, PanelJobContextBar, PanelTabNav } from "./panel-shell";
import { PanelTabPanels } from "./panel-tab-panels";

export function MainaChatPanel({ embedded = false, onRequestClose }: MainaChatPanelProps) {
  const p = useMainaPanel(embedded);

  const showComposerDock = Boolean(p.globalErr) || (p.activeTab === "chat" && !!p.jobData);

  return (
    <main className={`maina-panel${embedded ? " maina-panel--embed" : ""}`}>
      <PanelHeader embedded={embedded} onRequestClose={onRequestClose} />

      <PanelJobContextBar
        title={p.jobContextDisplay.title}
        subtitle={p.jobContextDisplay.subtitle}
        tone={p.jobContextDisplay.tone}
        tooltip={p.pageUrl || undefined}
      />

      <PanelTabNav activeTab={p.activeTab} onSelect={p.setActiveTab} />

      <section className="maina-tab-panel">
        <PanelTabPanels
          jobData={p.jobData}
          activeTab={p.activeTab}
          summaryText={p.summaryText}
          summaryLoading={p.summaryLoading}
          summaryErr={p.summaryErr}
          runSummary={p.runSummary}
          matchText={p.matchText}
          matchLoading={p.matchLoading}
          matchErr={p.matchErr}
          runMatch={p.runMatch}
          matchScore={p.matchScore}
          matchAnalysis={p.matchAnalysis}
          matchBodyText={p.matchBodyText}
          formDraft={p.formDraft}
          formDraftRaw={p.formDraftRaw}
          applyPhase={p.applyPhase}
          draftApplyFromForm={p.draftApplyFromForm}
          fillApplyOnPage={p.fillApplyOnPage}
          anyLoading={p.anyLoading}
          messages={p.messages}
          chatLoading={p.chatLoading}
          chatEndRef={p.chatEndRef}
          abortActive={p.abortActive}
        />
      </section>

      {showComposerDock ? (
        <PanelBottomBar
          globalErr={p.globalErr}
          onDismissErr={() => p.setGlobalErr("")}
          showChatComposer={p.activeTab === "chat" && !!p.jobData}
          chatLoading={p.chatLoading}
          inputValue={p.inputValue}
          onInputChange={p.setInputValue}
          onInputChangeResize={p.autoResizeTextarea}
          onKeyDown={p.handleChatKeyDown}
          onSend={() => void p.sendChat(p.inputValue)}
          onStop={p.abortActive}
          textareaRef={p.textareaRef}
        />
      ) : null}
    </main>
  );
}
