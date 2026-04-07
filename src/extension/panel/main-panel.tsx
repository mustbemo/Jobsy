import { useMainaPanel } from "./use-maina-panel";
import type { MainaChatPanelProps } from "./panel-types";
import { PanelConnectGate } from "./panel-connect-gate";
import { PanelBottomBar, PanelHeader, PanelJobContextBar, PanelTabNav } from "./panel-shell";
import { PanelTabPanels } from "./panel-tab-panels";

export function MainaChatPanel({ embedded = false, onRequestClose }: MainaChatPanelProps) {
  const p = useMainaPanel(embedded);

  const showComposerDock = Boolean(p.globalErr) || (p.activeTab === "chat" && !!p.jobData);
  const showJobTools =
    !p.panelBootLoading &&
    Boolean(p.accountUsername) &&
    !p.postLoginNeedsVault &&
    p.onboardingComplete;

  const accountInfo = p.accountUsername ? { displayName: p.accountUsername } : null;

  return (
    <main className={`maina-panel${embedded ? " maina-panel--embed" : ""}`}>
      <PanelHeader
        embedded={embedded}
        onRequestClose={onRequestClose}
        account={accountInfo}
        accountLoading={p.panelBootLoading}
        onSignOut={p.signOutAccount}
      />

      {showJobTools ? (
        <>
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
        </>
      ) : (
        <PanelConnectGate
          loading={p.panelBootLoading}
          loggedIn={Boolean(p.accountUsername)}
          postLoginNeedsVault={p.postLoginNeedsVault}
          needsOnboarding={Boolean(p.accountUsername) && !p.postLoginNeedsVault && !p.onboardingComplete}
          onboardingWizardBoot={p.onboardingWizardBoot}
          error={p.connectGateError}
          onRegister={p.submitRegister}
          onLogin={p.submitLogin}
          onVaultRecovery={p.submitVaultRecovery}
          onPersistOnboarding={p.persistOnboardingWizard}
          onCompleteOnboarding={p.completeOnboardingWizard}
          onSignOut={p.signOutAccount}
        />
      )}
    </main>
  );
}
