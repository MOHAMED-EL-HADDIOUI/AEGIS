/**
 * Deployed half of the AEGIS `/v1` REST+SSE surface. Nitro v3 auto-registers
 * `server/middleware/*` as global h3 middleware — same mechanism as the
 * platform PWA middleware next door. ALL handler logic lives in
 * `src/lib/aegis-v1.ts`; this shim is a thin Request bridge only.
 */
import { handleV1Request } from "../../src/lib/aegis-v1";

interface V1Event {
  url: URL;
  req: Request;
  [key: string]: unknown;
}

export default async function aegisV1Middleware(event: V1Event, next: () => unknown): Promise<unknown> {
  const path = event.url.pathname.replace(/\/{2,}/g, "/");
  if (!path.startsWith("/v1/") && path !== "/v1") return next();

  const isRead = event.req.method === "GET" || event.req.method === "HEAD";
  const init: RequestInit & { duplex?: "half" } = {
    method: event.req.method ?? "GET",
    headers: event.req.headers,
    body: isRead ? undefined : event.req.body,
  };
  if (!isRead) init.duplex = "half";
  const request = new Request(event.url, init);
  const response = await handleV1Request(request);
  return response ?? next();
}
