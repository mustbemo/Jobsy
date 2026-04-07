import { jsonWithCors } from "./extension-v1-cors";

export function extensionV1ServerError(request: Request, err: unknown): Response {
  console.error("[extension-v1]", err);
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes("relation") && message.includes("does not exist")) {
    return jsonWithCors(
      request,
      {
        error:
          "Database tables are missing. On the host that runs Next.js, run: npm run db:migrate",
      },
      { status: 503 },
    );
  }
  if (process.env.NODE_ENV === "development") {
    return jsonWithCors(request, { error: "Server error", detail: message }, { status: 500 });
  }
  return jsonWithCors(request, { error: "Server error" }, { status: 500 });
}
