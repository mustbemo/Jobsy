export const dynamic = "force-dynamic";

/**
 * GET handler that serves a tiny HTML page which auto-POSTs to Better Auth's
 * sign-out endpoint, then signals completion. The extension opens this in a
 * background tab so the browser attaches HttpOnly session cookies normally.
 */
export function GET() {
  const html = `<!DOCTYPE html>
<html><head><title>Signing out…</title></head>
<body>
<script>
function done(){
  document.title="MAINA_SIGNED_OUT";
  try{ location.replace("about:blank#MAINA_SIGNED_OUT"); }catch(e){}
}
fetch("/api/auth/sign-out",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:"{}"}).finally(done);
</script>
</body></html>`;
  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
