import type { TabId } from "./tab-config";
import { TABS } from "./tab-config";
import { TabNavIcon } from "./panel-nav-icons";

export function PanelHeader(props: {
  embedded: boolean;
  onRequestClose?: () => void;
}) {
  const { embedded, onRequestClose } = props;
  return (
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
  );
}

function JobContextIcon() {
  return (
    <svg className="maina-job-context-svg" width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M9 8V6a3 3 0 0 1 6 0v2M5 9.5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Z"
        stroke="currentColor"
        strokeWidth="1.55"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function JobContextErrorIcon() {
  return (
    <svg className="maina-job-context-svg" width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.55" />
      <path
        d="M12 8v5M12 16h.01"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PanelJobContextBar(props: {
  title: string;
  subtitle: string;
  tone?: "default" | "error";
  tooltip?: string;
}) {
  const { title, subtitle, tone = "default", tooltip } = props;
  const isError = tone === "error";
  return (
    <div
      className={`maina-job-context${isError ? " maina-job-context--error" : ""}`}
      title={tooltip || undefined}
      role="status"
    >
      <div className="maina-job-context-icon-slot" aria-hidden>
        {isError ? <JobContextErrorIcon /> : <JobContextIcon />}
      </div>
      <div className="maina-job-context-copy">
        <span className="maina-job-context-title">{title}</span>
        {subtitle ? <span className="maina-job-context-subtitle">{subtitle}</span> : null}
      </div>
    </div>
  );
}

export function PanelTabNav(props: {
  activeTab: TabId;
  onSelect: (id: TabId) => void;
}) {
  const { activeTab, onSelect } = props;
  return (
    <nav className="maina-tabs-wrap" aria-label="Maina sections">
      <div className="maina-tabs-row" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`maina-tab-${t.id}`}
            aria-selected={activeTab === t.id}
            aria-controls={`maina-tabpanel-${t.id}`}
            className={`maina-tab-link ${activeTab === t.id ? "maina-tab-link--active" : ""}`}
            onClick={() => onSelect(t.id)}
            title={t.hint}
          >
            <span className="maina-tab-link-inner">
              <TabNavIcon tabId={t.id} />
              <span className="maina-tab-link-label">{t.label}</span>
            </span>
          </button>
        ))}
      </div>
    </nav>
  );
}

export function PanelBottomBar(props: {
  globalErr: string;
  onDismissErr: () => void;
  showChatComposer: boolean;
  chatLoading: boolean;
  inputValue: string;
  onInputChange: (v: string) => void;
  onInputChangeResize: () => void;
  onKeyDown: (e: React.KeyboardEvent) => void;
  onSend: () => void;
  onStop: () => void;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
}) {
  const {
    globalErr,
    onDismissErr,
    showChatComposer,
    chatLoading,
    inputValue,
    onInputChange,
    onInputChangeResize,
    onKeyDown,
    onSend,
    onStop,
    textareaRef,
  } = props;

  return (
    <div className="maina-bottom maina-bottom--tabs">
      <div className="maina-bottom-inner">
        {globalErr ? (
          <div className="maina-chat-error maina-chat-error--compact">
            <p>{globalErr}</p>
            <button type="button" onClick={onDismissErr}>Dismiss</button>
          </div>
        ) : null}

        {showChatComposer ? (
          <div className="maina-input-row">
            <textarea
              ref={textareaRef}
              className="maina-textarea"
              placeholder="Ask about this role…"
              value={inputValue}
              onChange={(e) => {
                onInputChange(e.target.value);
                onInputChangeResize();
              }}
              onKeyDown={onKeyDown}
              disabled={chatLoading}
              rows={2}
            />
            {chatLoading ? (
              <button
                type="button"
                className="maina-send-btn maina-send-btn--stop"
                onClick={onStop}
                aria-label="Stop"
              >
                ■
              </button>
            ) : (
              <button
                type="button"
                className="maina-send-btn"
                onClick={onSend}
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
  );
}
