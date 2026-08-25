/**
 * Dev half of the AEGIS `/v1` REST+SSE surface (deployed half:
 * `server/middleware/aegis-v1.ts`, nitro). Registered before TanStack Start so
 * `/v1/*` never falls through to the SPA HTML fallback.
 *
 * ALL handler logic lives in `src/lib/aegis-v1.ts` — this shim only bridges
 * node req/res ↔ web Request/Response, including streaming bodies (SSE).
 */
export function aegisV1Plugin() {
  return {
    name: "app-builder:aegis-v1",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        try {
          const rawUrl = req.url ?? "";
          const pathOnly = rawUrl.split("?", 1)[0] ?? "";
          if (!pathOnly.startsWith("/v1/") && pathOnly !== "/v1") {
            next();
            return;
          }

          const host = String(
            req.headers["x-forwarded-host"] ?? req.headers.host ?? "localhost:8080",
          );
          const proto = String(
            req.headers["x-forwarded-proto"] ??
              ((req.socket?.encrypted) ? "https" : "http"),
          );
          const requestHeaders = new Headers();
          for (const [key, value] of Object.entries(req.headers)) {
            if (value === undefined) continue;
            if (Array.isArray(value)) {
              for (const v of value) requestHeaders.append(key, v);
            } else {
              requestHeaders.set(key, value);
            }
          }
          if (!requestHeaders.has("host")) requestHeaders.set("host", host);

          const hasBody = !["GET", "HEAD"].includes((req.method ?? "GET").toUpperCase());
          const request = new Request(`${proto}://${host}${rawUrl}`, {
            method: req.method ?? "GET",
            headers: requestHeaders,
            body: hasBody ? req : undefined,
            duplex: hasBody ? "half" : undefined,
          });

          const mod = (await server.ssrLoadModule("/src/lib/aegis-v1.ts"));
          const response = await mod.handleV1Request(request);
          if (!response) {
            next();
            return;
          }

          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          if (!response.body) {
            res.end();
            return;
          }
          // Stream (SSE responses must not be buffered into one end()).
          const reader = response.body.getReader();
          res.flushHeaders?.();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            res.write(Buffer.from(value));
          }
          res.end();
        } catch (err) {
          console.error("[app-builder] /v1 handler failed:", err);
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader("content-type", "text/plain; charset=utf-8");
            res.end("aegis v1 handler failed");
          } else {
            res.end();
          }
        }
      });
    },
  };
}
