const CHROME_EXT = /^chrome-extension:\/\/.+$/;

export function extensionV1CorsHeaders(request: Request): Headers {
  const h = new Headers();
  const origin = request.headers.get("origin");
  if (origin && CHROME_EXT.test(origin)) {
    h.set("Access-Control-Allow-Origin", origin);
    h.set("Vary", "Origin");
  } else {
    h.set("Access-Control-Allow-Origin", "*");
  }
  h.set("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS");
  h.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
  h.set("Access-Control-Max-Age", "86400");
  return h;
}

export function jsonWithCors(
  request: Request,
  body: unknown,
  init?: { status?: number },
): Response {
  return Response.json(body, {
    status: init?.status ?? 200,
    headers: extensionV1CorsHeaders(request),
  });
}
