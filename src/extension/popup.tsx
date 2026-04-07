import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { MSG } from "./lib/messages";

const OPENROUTER_KEY = "maina_ext_openrouter_key";

type Status = "idle" | "testing" | "connected" | "error";

function Popup() {
  const [status, setStatus] = useState<Status>("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [hasKey, setHasKey] = useState(false);
  const [keyInput, setKeyInput] = useState("");

  useEffect(() => {
    chrome.storage.local.get(OPENROUTER_KEY, (items) => {
      const v = items[OPENROUTER_KEY];
      const ok = typeof v === "string" && v.trim().length > 0;
      setHasKey(ok);
      if (ok) setKeyInput(v);
    });
  }, []);

  async function handleTest() {
    const apiKey = keyInput.trim();
    if (!apiKey) {
      setStatus("error");
      setErrorMsg("Paste your OpenRouter API key (set it in the side panel on Wellfound, or here).");
      return;
    }

    setStatus("testing");
    setErrorMsg("");
    try {
      const res = await chrome.runtime.sendMessage({ type: MSG.OPENROUTER_TEST, apiKey });
      if (!res?.ok) {
        setStatus("error");
        setErrorMsg(res?.message ?? "Connection failed");
        return;
      }
      await new Promise<void>((resolve, reject) => {
        chrome.storage.local.set({ [OPENROUTER_KEY]: apiKey }, () => {
          if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
          else resolve();
        });
      });
      setHasKey(true);
      setStatus("connected");
      setTimeout(() => setStatus("idle"), 3000);
    } catch (err) {
      setStatus("error");
      setErrorMsg(err instanceof Error ? err.message : "Connection failed");
    }
  }

  return (
    <div className="popup">
      <header className="popup-header">
        <div className="popup-logo">
          <span className="popup-logo-icon">M</span>
          <span className="popup-logo-text">Maina</span>
        </div>
        <span className="popup-version">v0.1</span>
      </header>

      <section className="popup-section">
        <div className={`popup-key-status ${hasKey ? "popup-key-status--ok" : "popup-key-status--missing"}`}>
          <span className="popup-key-dot" />
          <span>{hasKey ? "OpenRouter key in storage" : "No key in storage yet"}</span>
        </div>

        <p className="popup-hint">
          Prefer signing in from the <strong>side panel</strong> on a Wellfound job page (Alt+Shift+M). You can also
          paste a key here to store it locally.
        </p>

        <label className="popup-label" htmlFor="or-key">
          OpenRouter API key
        </label>
        <input
          id="or-key"
          type="password"
          className="popup-input"
          value={keyInput}
          onChange={(e) => setKeyInput(e.target.value)}
          placeholder="sk-or-…"
          autoComplete="off"
        />

        <button
          className="popup-btn popup-btn--primary"
          onClick={() => void handleTest()}
          disabled={status === "testing"}
        >
          {status === "testing" ? "Testing…" : status === "connected" ? "Saved!" : "Test & save key"}
        </button>

        {status === "error" && errorMsg && <div className="popup-error">{errorMsg}</div>}

        {status === "connected" && <div className="popup-success">Key is valid and saved locally.</div>}
      </section>

      <footer className="popup-footer">
        <p className="popup-shortcut">Alt+Shift+M toggles the sidebar on Wellfound</p>
      </footer>
    </div>
  );
}

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(<Popup />);
}
