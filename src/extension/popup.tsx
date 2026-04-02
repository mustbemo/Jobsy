import { useState } from "react";
import { createRoot } from "react-dom/client";
import { getApiKey, hasApiKey } from "./lib/storage";
import { testConnection } from "./lib/openrouter";

type Status = "idle" | "testing" | "connected" | "error";

function Popup() {
  const [status, setStatus] = useState<Status>("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const keyConfigured = hasApiKey();

  async function handleTest() {
    const apiKey = getApiKey();
    if (!apiKey) {
      setStatus("error");
      setErrorMsg("No API key found. Add OPENROUTER_API_KEY to .env and rebuild.");
      return;
    }

    setStatus("testing");
    setErrorMsg("");
    try {
      await testConnection(apiKey);
      setStatus("connected");
      setTimeout(() => setStatus("idle"), 3000);
    } catch (err) {
      setStatus("error");
      const message = err && typeof err === "object" && "message" in err
        ? (err as { message: string }).message
        : "Connection failed";
      setErrorMsg(message);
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
        <div className={`popup-key-status ${keyConfigured ? "popup-key-status--ok" : "popup-key-status--missing"}`}>
          <span className="popup-key-dot" />
          <span>{keyConfigured ? "API key configured" : "API key missing"}</span>
        </div>

        {!keyConfigured && (
          <p className="popup-hint">
            Add <code>OPENROUTER_API_KEY</code> to your <code>.env</code> file and run <code>npm run build:extension</code>
          </p>
        )}

        <button
          className="popup-btn popup-btn--primary"
          onClick={handleTest}
          disabled={status === "testing" || !keyConfigured}
        >
          {status === "testing" ? "Testing..." : status === "connected" ? "Connected!" : "Test Connection"}
        </button>

        {status === "error" && errorMsg && (
          <div className="popup-error">{errorMsg}</div>
        )}

        {status === "connected" && (
          <div className="popup-success">API key is valid and working.</div>
        )}
      </section>

      <footer className="popup-footer">
        <p className="popup-shortcut">Option+Shift+M to toggle sidebar</p>
      </footer>
    </div>
  );
}

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(<Popup />);
}
