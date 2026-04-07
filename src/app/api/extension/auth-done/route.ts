export const dynamic = "force-dynamic";

/**
 * After web onboarding (e.g. from extension flow), redirect may land here.
 * Auto-closes the popup window when opened from the extension.
 */
export function GET() {
  const html = `<!DOCTYPE html>
<html>
<head><title>MAINA_AUTH_DONE</title>
<style>
  body { margin:0; display:flex; align-items:center; justify-content:center;
         height:100vh; font-family:system-ui,sans-serif; background:#FFF8F0; color:#1c1917; }
  .card { text-align:center; padding:24px; }
  .check { font-size:48px; }
  p { margin:8px 0 0; font-size:14px; color:#78716c; }
</style>
</head>
<body>
  <div class="card">
    <div class="check">&#10003;</div>
    <h2>Signed in</h2>
    <p>Closing this window…</p>
  </div>
  <script>setTimeout(function(){ window.close(); }, 400);</script>
</body>
</html>`;
  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
